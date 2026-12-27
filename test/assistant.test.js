const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

// Aislar las pruebas de cualquier configuración real del bot.
for (const v of ['GROQ_API_KEY','GROQ_MODEL','GROQ_VISION_MODEL','DATABASE_URL','IA_LIBRARY_PATH','IA_DATA_DIR','IA_LOCAL_ONLY']) delete process.env[v];
const { createStore, teach, sensitive, InputError } = require('../utils/assistant/store');
const { createEngine } = require('../utils/assistant/engine');
const { calculate, findLesson, similar, wikipedia } = require('../utils/assistant/knowledge');
const { route, payload, readAttachment, button } = require('../utils/assistant/discord');
const { registerGuild } = require('../utils/assistant/register');
const { Collection, PermissionFlagsBits } = require('discord.js');
const ai = require('../utils/ai');
const commands = new Collection();
for (const name of ['ia','memoria','aqui','dado','dados','welcomeset','moderacion','ping','ayuda','avatar']) {
    const mod = require('../commands/' + name);
    commands.set(mod.data.name, mod);
}
const client = { user: { id: '900' }, commands, ws: { ping: 34 } };
const ctx = { user: { id: '1' }, client, guild: { memberCount: 124 }, guildId: '100', channelId: '10', mode: 'auto' };
function fixture() {
    const calls = [];
    let time = 100;
    const state = { paused: false, lessons: [] };
    const engine = createEngine({
        memory: { get: async () => state },
        ai: { enabled: () => true, complete: async (messages, options) => {
            calls.push({ messages, options });
            return 'Respuesta simulada ' + calls.length;
        } },
        now: () => time,
    });
    const ask = (question, change = {}, extra = {}) => engine.ask({ ...ctx, ...change }, { question, ...extra });
    return { engine, calls, state, ask, tick: ms => { time += ms; } };
}
async function temporary(t) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'soledad-ia-'));
    t.after(() => fs.rm(dir, { recursive: true, force: true }));
    return dir;
}

test('sin clave carga el chat y el cliente compartido no inicia ninguna petición', async () => {
    assert.equal(ai.enabled(), false);
    assert.equal(ai.openai, null);
    assert.equal(await ai.generateAIMessage('prueba'), null);
    assert.equal(commands.get('ia').data.toJSON().options[0].name, 'pregunta');
});

test('adaptador de Groq usa solo la respuesta final y elige modelo según el adjunto', async () => {
    const calls = [];
    const api = { chat: { completions: { create: async body => {
        calls.push(body);
        return { choices: [{ message: { content: ' Bien ', reasoning: 'interno' } }] };
    } } } };
    assert.equal(await ai.complete([], { api, deep: true }), 'Bien');
    await ai.complete([], { api, vision: true });
    assert.equal(calls[0].include_reasoning, false);
    assert.equal(calls[0].reasoning_effort, 'medium');
    assert.notEqual(calls[0].model, calls[1].model);
});

test('almacenamiento atómico, edición, reinicio, aislamiento y sin historial en disco', async t => {
    const folder = await temporary(t), s = createStore({ folder });
    await Promise.all([s.update('1', x => teach(x, '¿Dónde es el evento?', 'En la plaza')),
        s.update('1', x => teach(x, 'Horarios del torneo', 'Los lunes'))]);
    await s.update('1', x => teach(x, 'donde es el evento', 'En el parque'));
    const restarted = createStore({ folder });
    const state = await restarted.get('1');
    assert.equal(state.lessons.length, 2);
    assert.equal(findLesson('¿Dónde es el evento?', state.lessons).a, 'En el parque');
    assert.equal(findLesson('horarios del toreno', state.lessons).a, 'Los lunes');
    assert.equal((await restarted.get('2')).lessons.length, 0);
    assert.deepEqual(Object.keys(state).sort(), ['channel','lessons','paused']);
    await assert.rejects(s.update('../3', () => {}), InputError);
});

test('una lectura corrupta no destruye los datos originales', async t => {
    const folder = await temporary(t), s = createStore({ folder });
    await fs.writeFile(path.join(folder, '1.json'), 'incompleto');
    await assert.rejects(s.update('1', x => { x.paused = true; }));
    assert.equal(await fs.readFile(path.join(folder, '1.json'), 'utf8'), 'incompleto');
});

test('filtra credenciales, evita enseñar menciones o mezclar números', async () => {
    const { state, ask, calls } = fixture();
    assert.equal(sensitive('Hola <@123456789012345678>'), false);
    assert.throws(() => teach(state, 'Recordar', '@everyone'), InputError);
    assert.throws(() => teach(state, 'Hola', 'correo@example.org'), InputError);
    await assert.rejects(ask('password = ejemplo'), InputError);
    assert.equal(calls.length, 0);
    assert.equal(similar('casa', 'casa'), true);
    assert.equal(similar('equipo1','equipo2'), false);
    teach(state, 'Fecha evento 1', 'Mañana');
    assert.equal(findLesson('Fecha evento 2', state.lessons), null);
});

test('las lecciones y el chat local no se reenvían al modelo', async () => {
    const { state, ask, calls } = fixture();
    teach(state, 'horario del club', 'Los viernes');
    assert.equal((await ask('El horario del club')).text, 'Los viernes');
    await ask('¿Qué es filosofía?');
    await ask('Explica un eclipse');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].messages.length, 2);
    assert.doesNotMatch(JSON.stringify(calls), /viernes|filosofía/);
});

test('seguimiento de comandos reales, subcomandos y corrección de una errata', async () => {
    const { ask, calls } = fixture();
    assert.match((await ask('¿Cómo uso /welcomest?')).text, /welcomeset probar/);
    assert.match((await ask('¿Qué permisos necesito?')).text, /Administrator/);
    assert.match((await ask('¿Cómo puedo banear a alguien?')).text, /moderacion ban/);
    assert.match((await ask('/memoria ensenar')).text, /respuesta.*obligatorio/);
    assert.match((await ask('Recomienda comandos para moderar')).text, /moderacion/);
    assert.equal(calls.length, 0);
});

test('cálculo con precedencia, decimales, signos y entradas inválidas', () => {
    assert.match(calculate('¿Cuánto es (2+4)*3-1,5?'), /16.5/);
    assert.match(calculate('-2 * -3'), /6/);
    assert.match(calculate('9/0'), /cero/);
    assert.equal(calculate('2+process.exit()'), null);
});

test('juegos, avatar y estadísticas funcionan sin proveedor', async () => {
    const { ask, calls } = fixture();
    assert.match((await ask('tira 2d6')).text, /2d6/);
    assert.match((await ask('¿Cuántos miembros hay?')).text, /124/);
    assert.match((await ask('lanza una moneda')).text, /Cara|Cruz/);
    assert.match((await ask('avatar <@123456789012345678>', { mentions: new Map([['123456789012345678',{ displayAvatarURL: () => 'imagen' }]]) })).text, /imagen/);
    assert.equal(calls.length, 0);
});

test('el contexto separa usuario, canal, servidor, modo local y visibilidad', async () => {
    const { ask, calls } = fixture();
    await ask('diseña un motor');
    await ask('continúa');
    assert.equal(calls[1].messages[1].content, 'diseña un motor');
    for (const changes of [{private:true},{user:{id:'2'}},{channelId:'11'},{guildId:'101'}]) {
        await ask('continúa', changes);
        assert.equal(calls.at(-1).messages.length, 2);
    }
    assert.equal((await ask('continúa', {mode:'local'})).kind, 'local');
    assert.equal(calls.length, 6);
});

test('olvido, conversación nueva, pausa y caducidad', async () => {
    const { ask, engine, state, tick, calls } = fixture();
    await ask('Llámame Sol');
    assert.match((await ask('¿Cómo me llamo?')).text, /Sol/);
    await ask('olvida la conversación');
    assert.equal(engine.current(ctx), null);
    await ask('hola');
    tick(31 * 60000);
    assert.equal(engine.current(ctx), null);
    await ask('prueba uno');
    await ask('prueba dos', {}, {reset:true});
    assert.equal(calls.at(-1).messages.length, 2);
    state.paused = true;
    assert.throws(() => teach(state,'prueba','secreto'), InputError);
    assert.equal((await ask('sigue')).tag, undefined);
    assert.equal(engine.current(ctx), null);
    assert.equal(calls.at(-1).messages.length, 2);
});

test('el límite por usuario se libera y no bloquea el olvido', async () => {
    const { ask, tick } = fixture();
    for (let n = 0; n < 12; n++) await ask('hola');
    await assert.rejects(ask('hola'), /Espera/);
    await ask('olvida todo');
    tick(60001);
    assert.equal((await ask('hola')).kind, 'local');
});

test('una segunda petición simultánea no pisa la primera', async () => {
    const { ask } = fixture();
    const first = ask('primera consulta');
    await assert.rejects(ask('otra'), /anterior/);
    await first;
});

test('la consulta a Wikipedia usa dominio fijo, enlace real y descarta peticiones sensibles', async () => {
    const request = async url => {
        assert.equal(url.hostname,'es.wikipedia.org');
        assert.equal(url.searchParams.get('gsrsearch'), 'Saturno');
        return Response.json({ query: { pages: [{ title:'Saturno', extract:'Un planeta', pageid:12, index:1 }] } });
    };
    assert.match(await wikipedia('¿Qué es Saturno?', 'invalido', request), /curid=12/);
    await assert.rejects(wikipedia('http://otro.host', 'es', request), InputError);
});

test('admite archivos de Discord, verifica contenido, límites y evita otros destinos', async () => {
    const file = { url: 'https://cdn.discordapp.com/attachments/1/2/a.js', name:'a.js', size:20 };
    const request = async () => new Response('let x = 2;');
    assert.equal((await readAttachment(file, request)).text, 'let x = 2;');
    await assert.rejects(readAttachment({ ...file, url:'https://otro.host/a.js' }, request), InputError);
    await assert.rejects(readAttachment({ ...file, size:26000 },request), InputError);
    await assert.rejects(readAttachment(file, async () => new Response(Buffer.alloc(25000))), InputError);
    await assert.rejects(readAttachment({ ...file, contentType:'image/png' }, request), InputError);
    const png = await readAttachment({ ...file,contentType:'image/png' }, async () => new Response(Buffer.from('89504e470d0a1a0a', 'hex')));
    assert.match(png.image, /^data:image\/png;base64,/);
});

test('la imagen se adjunta solo al turno actual, el contenido no se guarda', async () => {
    const { ask, calls } = fixture();
    await ask('describe', {}, { attachment:{image:'data:image/png;base64,AAAA'} });
    assert.equal(calls[0].messages[1].content[1].type, 'image_url');
    assert.equal(calls[0].options.vision, true);
    await ask('continuamos');
    assert.equal(calls[1].messages.length, 2);
    await assert.rejects(ask('archivo', {mode:'local'}, {attachment:{image:'imagen'}}), InputError);
});

test('respuestas largas conservan todo el contenido sin ping ni corte de código', () => {
    const text = '```js\n' + 'a'.repeat(4100) + '\n```';
    const result = payload({text,kind:'Groq',tag:'x'}, ctx);
    assert.ok(result.content.length <= 2000);
    assert.equal(result.files[0].attachment.toString(), text);
    assert.deepEqual(result.allowedMentions.parse, []);
    assert.equal(result.components[0].toJSON().components.length, 4);
});

test('respeta canales, pausas, webhooks, otros usuarios y el comando de citas', () => {
    const msg = { ...ctx, author:ctx.user, content:'Hola', mentions:{ users:new Collection() } };
    const channel = {id:'10', mode:'local',paused:false};
    assert.equal(route(msg,null),null);
    assert.equal(route(msg,channel).mode,'local');
    assert.equal(route(msg,{...channel,paused:true}),null);
    assert.equal(route({...msg,content:'<@900> frase hola'},channel),null);
    assert.equal(route({...msg,content:'<@900> ia pregunta'},null).question,'pregunta');
    assert.equal(route({...msg,author:{bot:true}},channel),null);
    assert.equal(route({...msg,webhookId:'1'},channel),null);
    assert.equal(route({...msg,mentions:{everyone:true}},channel),null);
    assert.equal(route({...msg,reference:{messageId:'3'}},channel),null);
});

test('los botones ajenos y caducados se rechazan en privado', async () => {
    const i = { ...ctx, customId:'soleia:2:g:auto:old:clear', reply:async x=>x };
    assert.match((await button(i)).content,/Solo/);
    i.customId = 'soleia:1:g:auto:old:expand';
    assert.match((await button(i)).content,/activa/);
});

test('los controles administrativos se registran por servidor y comprueban permisos al ejecutar', async () => {
    const registered = [];
    await registerGuild({ client, commands:{ create:async x=>registered.push(x) } });
    assert.deepEqual(registered.map(x=>x.name).sort(), ['aqui','memoria']);
    for (const item of registered) {
        assert.equal(item.default_member_permissions, PermissionFlagsBits.ManageGuild.toString());
        const reply = await commands.get(item.name).execute({ ...ctx,reply:async x=>x });
        assert.equal(reply.flags,64);
        assert.match(reply.content,/Administrar/);
    }
});

test('las estadísticas solo agregan preguntas públicas y se pueden reiniciar', async () => {
    const { ask, engine } = fixture();
    await ask('¿Cómo uso /dado?');
    await ask('¿Cómo uso /memoria?', {private:true});
    const top = await ask('¿Qué comandos son los más consultados?');
    assert.match(top.text, /dado/);
    assert.doesNotMatch(top.text, /memoria/);
    engine.clearGuild(ctx.guildId, true);
    assert.equal(engine.stats(ctx.guildId).total, 0);
});

test('borrar durante una respuesta pendiente evita recuperar la conversación', async () => {
    const { engine, ask } = fixture();
    const job = ask('explica el eclipse');
    engine.clearGuild(ctx.guildId, true);
    await assert.rejects(job, /configuración cambió/);
    assert.equal(engine.current(ctx), null);
});

test('mencionar al bot usa la IA local salvo petición de modo automático o configuración de canal', () => {
    const message = { ...ctx, author:ctx.user, content:'<@900> pregunta', mentions:{users:new Collection()} };
    assert.equal(route(message,null).mode,'local');
    assert.equal(route({...message, content:'<@900> ia pregunta'},null).mode,'auto');
    assert.equal(route(message,{id:'10', mode:'auto', paused:false}).mode,'auto');
});

test('el enlace oficial queda en el pie sin tarjeta de invitación ni otro contador', () => {
    const {MessageFlags} = require('discord.js');
    for (const text of ['Hay 3 miembros.', 'x'.repeat(2500)]) {
        const response = payload({text, kind:'datos del servidor', tag:'x'}, ctx);
        assert.equal(response.flags, MessageFlags.SuppressEmbeds);
        assert.ok(response.content.endsWith('[Servidor oficial ↗](<https://discord.gg/XRD7S6gRHu>)'));
        assert.ok(response.components.length);
    }
});
