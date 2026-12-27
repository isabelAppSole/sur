const http = require('node:http');
const path = require('node:path');
const { readFileSync } = require('node:fs');
const { randomBytes } = require('node:crypto');
const { PermissionFlagsBits } = require('discord.js');
const { InputError, store } = require('../assistant/store');
const { settings, validate } = require('./preferences');
const { engine } = require('../assistant/engine');
const { enabled } = require('../ai');
const { diagnostics } = require('./platform');

const files = new Map([['/', ['index.html','text/html']], ['/panel.js',['panel.js','text/javascript']],
    ['/panel.css',['panel.css','text/css']]].map(([url,[file,type]]) =>
        [url, { content:readFileSync(path.join(__dirname,'../../panel',file)), type }]));
const nonce = () => randomBytes(32).toString('base64url');

function originFromEnv() {
    const raw = process.env.NEXUS_PANEL_URL || (process.env.RAILWAY_PUBLIC_DOMAIN && 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN) ||
        process.env.RENDER_EXTERNAL_URL;
    if (!raw) return null;
    const url = new URL(raw);
    if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1','localhost'].includes(url.hostname)))
        || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new InputError('Configura el origen HTTPS de Nexus.');
    return url.origin;
}
async function applySettings(guildId, next, memory = store, expected) {
    const config = validate(next);
    await memory.update(guildId, state => {
        if (expected && JSON.stringify(settings(state)) !== JSON.stringify(validate(expected)))
            throw new InputError('Cambió la configuración. Actualiza la página antes de guardar.');
        state.nexus = config;
    });
    engine.clearGuild(guildId);
    if (!config.voice || !config.cloud) require('./voice').shutdown(guildId);
}
function createPanel(client, origin, { memory = store, now = Date.now } = {}) {
    const secure = origin.startsWith('https:');
    const cookie = secure ? '__Host-nexus' : 'nexus_dev';
    const codes = new Map(), sessions = new Map();
    function prune() {
        for (const map of [codes,sessions]) for (const [key, v] of map)
            if (v.expires <= now()) map.delete(key);
    }
    function enter(interaction) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) throw new InputError('Necesitas Administrar servidor.');
        prune();
        const code = nonce();
        for (const [k,v] of codes) if (v.uid === interaction.user.id) codes.delete(k);
        if (codes.size >= 1000) throw new InputError('Hay demasiados accesos pendientes.');
        codes.set(code,{guild:interaction.guildId,uid:interaction.user.id,expires:now()+120000});
        return origin + '/#' + code;
    }
    async function authorize(record) {
        const guild = client.guilds.cache.get(record?.guild);
        if (!guild || record.expires <= now()) return null;
        const member = await guild.members.fetch({user:record.uid,force:true}).catch(()=>null);
        return member?.permissions.has(PermissionFlagsBits.ManageGuild) ? guild : null;
    }
    async function body(req) {
        const parts = [];
        let size = 0;
        for await (const chunk of req) {
            size += chunk.length;
            if (size > 4096) throw new InputError('Solicitud demasiado grande.');
            parts.push(chunk);
        }
        return JSON.parse(Buffer.concat(parts).toString());
    }
    async function handle(req,res) {
        res.setHeader('Cache-Control','no-store');
        res.setHeader('Referrer-Policy','no-referrer');
        res.setHeader('X-Content-Type-Options','nosniff');
        res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
        const json = (status,value) => {
            res.writeHead(status, {'Content-Type':'application/json; charset=utf-8'});
            res.end(JSON.stringify(value));
        };
        const denied = () => json(403,{error:'Acceso caducado o sin permisos. Usa /nexus panel en Discord.'});
        const asset = files.get(req.url);
        if (asset && req.method === 'GET') {
            res.writeHead(200, {'Content-Type':asset.type + '; charset=utf-8'});
            return res.end(asset.content);
        }
        if (req.url === '/health' && req.method === 'GET') return json(200,{ready:client.isReady()});
        if (!['/api/login','/api/logout','/api/guild'].includes(req.url)) return json(404,{error:'Ruta desconocida.'});
        if (req.method !== 'GET' && (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json')) return denied();
        prune();
        const id = (req.headers.cookie || '').split(/;\s*/).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length + 1);
        const sessionCookie = (token, ttl) => res.setHeader('Set-Cookie',cookie + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + ttl + (secure ? '; Secure' : ''));
        if (req.url === '/api/login' && req.method === 'POST') {
            const {code} = await body(req);
            const record = codes.get(code);
            codes.delete(code);
            if (!record || !await authorize(record)) return denied();
            sessions.delete(id);
            if (sessions.size >= 1000) sessions.delete(sessions.keys().next().value);
            const sid = nonce();
            sessions.set(sid,{...record,expires:now()+900000});
            sessionCookie(sid,900);
            return json(200,{ok:true});
        }
        if (req.url === '/api/logout' && req.method === 'POST') {
            sessions.delete(id);
            sessionCookie('',0);
            return json(200,{ok:true});
        }
        const session = sessions.get(id);
        if (!session || req.url !== '/api/guild') return denied();
        const data = req.method === 'PUT' ? await body(req) : null;
        const guild = await authorize(session);
        if (!guild || sessions.get(id) !== session) { sessions.delete(id); return denied(); }
        if (req.method === 'PUT') {
            if (data?.guild !== guild.id || !data.original) return denied();
            await applySettings(guild.id,data.config,memory,data.original);
        } else if (req.method !== 'GET') return denied();
        const state = await memory.get(guild.id);
        return json(200,{guild:guild.id, name:guild.name, config:settings(state), groq:enabled(),
            lessons:state.lessons.length, paused:state.paused, channel:!state.channel ? 'Sin configurar' :
                state.channel.paused ? 'En pausa' : 'Activo', guard:!!state.guard,
            queries:engine.stats(guild.id).total, intents:diagnostics(client)});
    }
    const server = http.createServer({requestTimeout:12000,headersTimeout:10000},(req,res) => {
        const serve = req.url.startsWith('/astra/') ? require('./astra').handle : handle;
        serve(req,res).catch(err=>{
            if (res.headersSent) return res.end();
            res.writeHead(err instanceof InputError ? 409 : 400,{'Content-Type':'application/json'});
            res.end(JSON.stringify({error:err instanceof InputError ? err.message : 'No se pudo procesar la solicitud.'}));
        });
    });
    const sweep = setInterval(prune,60000);
    sweep.unref();
    server.once('close',()=>{ clearInterval(sweep); sessions.clear(); codes.clear(); });
    return {server,enter};
}
function startPanel(client) {
    const origin = originFromEnv();
    if (!origin) return;
    const panel = createPanel(client,origin);
    const local = origin.startsWith('http:');
    panel.server.on('error',err=>{ client.nexusPanel = null; console.warn('Panel Nexus',err.code); });
    panel.server.listen(Number(process.env.PORT || new URL(origin).port || (!local && process.env.SERVER_PORT) || 3000), local ? '127.0.0.1' : '0.0.0.0',()=>{
        client.nexusPanel = panel;
        console.log('Panel Nexus activo');
    });
}
module.exports = { startPanel, originFromEnv, createPanel, applySettings };
