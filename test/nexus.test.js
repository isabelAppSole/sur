const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { once } = require('node:events');
const { ChannelType, ApplicationFlagsBitField, GatewayIntentBits: G, PermissionsBitField, UserFlagsBitField } = require('discord.js');

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'sole-nexus-'));
after(() => fs.rmSync(folder, { force:true, recursive:true }));
for (const name of ['DATABASE_URL','GROQ_API_KEY','IA_LOCAL_ONLY','IA_LIBRARY_PATH','NEXUS_DISABLE_INTENTS']) delete process.env[name];
process.env.IA_DATA_DIR = folder;
const { createStore, store, teach } = require('../utils/assistant/store');
const { engine, createEngine } = require('../utils/assistant/engine');
const { profiles, createPreferences, defaults, validate } = require('../utils/nexus/preferences');
const { selectIntents, startupIntents, invite, verification } = require('../utils/nexus/platform');
const { parse, createActions } = require('../utils/nexus/actions');
const { createGuardian, privateLog } = require('../utils/nexus/guardian');
const { createPanel } = require('../utils/nexus/panel');
const { synthesize, audioFile, capture, stereo, transcribe, wav } = require('../utils/nexus/voice');
const nexus = require('../commands/nexus');

function context(guildId = '10', user = '1') {
    return {guildId,user:{id:user},channelId:'30',client:{commands:new Map()},mode:'auto',private:true};
}
function call(sub, options = {}, admin = false) {
    return {...context(), memberPermissions:{has:()=>admin},
        options:{getSubcommand:()=>sub,getString:k=>options[k],getBoolean:k=>options[k]}};
}

test('Discord pide solo los accesos concedidos y respeta las exclusiones locales', async () => {
    const F = ApplicationFlagsBitField.Flags;
    const basic = selectIntents(0);
    assert.ok(basic.includes(G.GuildVoiceStates));
    for (const id of [G.MessageContent,G.GuildPresences,G.GuildMembers]) assert.ok(!basic.includes(id));
    const flags = F.GatewayMessageContentLimited | F.GatewayGuildMembers | F.GatewayPresence;
    const intents = await startupIntents('fixture',{get:async route=>{
        assert.equal(route,'/applications/@me');
        return {flags};
    }});
    for (const id of [G.MessageContent,G.GuildPresences,G.GuildMembers]) assert.ok(intents.includes(id));
    assert.deepEqual(selectIntents(flags,'GuildMembers,GuildPresences,MessageContent'),basic);
    const query = new URL(invite('123')).searchParams;
    const rights = new PermissionsBitField(BigInt(query.get('permissions')));
    assert.ok(!rights.has('Administrator'));
    assert.ok(rights.has(['SendMessages','AttachFiles']));
});

test('la insignia depende de VerifiedBot, sin inferencias por número de servidores', async () => {
    let flags = new UserFlagsBitField();
    const client = {user:{id:'1'},guilds:{cache:{size:1000}},users:{fetch:async()=>({flags})}};
    assert.doesNotMatch(await verification(client), /✅/);
    flags = new UserFlagsBitField('VerifiedBot');
    client.guilds.cache.size = 1;
    assert.match(await verification(client), /✅/);
    flags = null;
    assert.match(await verification(client), /no disponible/);
});

test('Nexus separa controles administrativos y exige aceptación para la voz y el perfil', async () => {
    assert.equal(nexus.data.toJSON().options.length,15);
    for (const sub of ['panel','configurar','seguridad']) await assert.rejects(nexus.respond(call(sub)), /Administrar servidor/);
    for (const sub of ['hablar','audio']) assert.match(await nexus.respond(call(sub,{aceptar:false})), /cancelado/);
    await assert.rejects(nexus.respond(call('perfil',{tono:'tutora'})), /aceptar/);
    await assert.rejects(profiles.rate('10','1','useful'), /perfil/);
    assert.equal(await profiles.read('10','1'),null);
    assert.equal(fs.existsSync(path.join(folder,'p_10_1.json')),false);
    const replies = [];
    await nexus.execute({...call('privacidad'), deferReply:async v=>replies.push(v), editReply:async v=>replies.push(v)});
    assert.equal(replies[0].flags,64);
    assert.match(replies[1].content,/Groq/);
});

test('perfil persistente por usuario y servidor, descarga privada, corrección y borrado', async () => {
    const question = '¿Cuándo ensayamos?';
    await store.update('10', s => teach(s,question,'Los viernes.'));
    await nexus.respond(call('perfil',{aceptar:true,tono:'tutora',apodo:'Luna'}));
    await nexus.respond(call('corregir',{pregunta:question,respuesta:'Los martes.'}));
    await profiles.rate('10','1','breve');
    await profiles.rate('10','1','useful');
    const p = await createPreferences(createStore({folder})).read('10','1');
    assert.deepEqual(p.ratings,{improve:1,useful:1});
    assert.equal(p.length,'breve');
    assert.equal(await profiles.read('11','1'),null);
    assert.equal(await profiles.read('10','2'),null);
    const ctx = context();
    assert.match((await engine.ask(ctx,{question:'Hola'})).text,/Luna.*aprender/);
    assert.doesNotMatch((await engine.ask({...ctx,private:false},{question:'Hola'})).text,/Luna/);
    assert.equal((await engine.ask(ctx,{question})).text,'Los martes.');
    for (const other of [{...ctx,private:false}, {...ctx,private:false,voice:true},context('10','2')])
        assert.equal((await engine.ask(other,{question})).text,'Los viernes.');
    assert.deepEqual(engine.current(ctx).history,[]);
    const file = (await nexus.respond(call('datos'))).files[0];
    assert.equal(JSON.parse(file.attachment)[0].respuesta,'Los martes.');
    await nexus.respond(call('quitar',{pregunta:question}));
    assert.equal((await engine.ask(ctx,{question})).text,'Los viernes.');
    await nexus.respond(call('olvidar',{confirmar:false}));
    assert.ok(await profiles.read('10','1'));
    await nexus.respond(call('olvidar',{confirmar:true}));
    assert.equal(engine.current(ctx),null);
    assert.equal(engine.current({...ctx,private:false}),null);
    assert.ok(engine.current(context('10','2')));
    assert.equal(await profiles.read('10','1'),null);
    assert.equal(fs.existsSync(path.join(folder,'p_10_1.json')),false);
    assert.equal((await store.get('10')).lessons.length,1);
});

test('el modelo recibe el estilo y respeta el bloqueo de nube sin recibir las correcciones ni el apodo', async () => {
    const ctx = {...context('12'),mode:'estudio'};
    await profiles.set('12','1',{consent:true,tone:'directa',alias:'Isabel'});
    await profiles.correct('12','1','Mi color','Turquesa');
    const sent = [];
    const ai = {enabled:()=>true, complete:async m=>{sent.push(m);return 'Entendido';}};
    const chat = createEngine({ai});
    await chat.ask(ctx,{question:'Cuéntame algo de historia.'});
    assert.match(sent[0][0].content,/Ve al punto/);
    assert.doesNotMatch(JSON.stringify(sent),/Isabel|Turquesa/);
    await store.update('12',s=>{s.nexus={...defaults,cloud:false};});
    const result = await chat.ask(ctx,{question:'Explícame el tiempo atmosférico'});
    assert.notEqual(result.kind,'Groq');
    assert.equal(sent.length,1);
});

test('borrar el contexto durante una consulta impide que vuelva a guardarse la respuesta pendiente', async () => {
    const began = Promise.withResolvers(), result = Promise.withResolvers();
    const chat = createEngine({ai:{enabled:()=>true, complete:()=>{began.resolve();return result.promise;}}});
    const ctx = {...context('13'),mode:'codigo'};
    const request = chat.ask(ctx,{question:'Un ejemplo de JavaScript'});
    await began.promise;
    chat.clearUser(ctx.guildId,ctx.user.id);
    result.resolve('Ejemplo');
    await assert.rejects(request,/cambió/);
    assert.equal(chat.current(ctx),null);
});

test('las acciones se limitan a solicitudes explícitas de texto y validan parámetros', async () => {
    assert.equal(parse('fija el mensaje 12345678901234567').type,'pin');
    assert.equal(parse('Cambia el tema del canal a Música').text,'Música');
    assert.equal(parse('por favor, pon el modo lento a 15 segundos').seconds,15);
    assert.equal(parse('banealo'),null);
    assert.equal(parse('Explica cómo se usa pon modo lento 1'),null);
    assert.throws(()=>parse('pon modo lento 99999'),/21600/);
    assert.throws(()=>parse('crea una encuesta ¿Jugamos? | Sí | Sí'),/opciones/);
    const actions = createActions();
    for (const extra of [{hasFile:true},{voice:true},{mode:'codigo'}])
        assert.equal(await actions.preview({...context(),...extra},'pon modo lento 5'),null);
    await assert.rejects(actions.preview(context(),'pon el tema del canal a @everyone'),/menciones/);
});

test('confirmaciones de un uso con contexto, caducidad y revalidación de permisos y configuración', async () => {
    let now = 1, access = true, enabled = true;
    const actions = createActions({get:async()=>({nexus:{actions:enabled}})},()=>now);
    const sent = [];
    const channel = {type:ChannelType.GuildText,permissionsFor:()=>({has:()=>access}),send:async x=>sent.push(x)};
    const guild = {members:{me:{},fetch:async()=>({}),fetchMe:async()=>({})},channels:{fetch:async()=>channel}};
    const ctx = {...context('14'),channel,member:{},guild,reply:x=>x.content,editReply:x=>x.content,deferUpdate:async()=>{}};
    const make = async (n=0) => (await actions.preview(ctx,'crea una encuesta ¿Cuándo? | Hoy | Mañana')).components[0].toJSON().components[n].custom_id;
    let customId = await make();
    for (const extra of [{user:{id:'9'}},{channelId:'90'},{guildId:'99'}])
        assert.match(await actions.run({...ctx,customId,...extra}),/caducó/);
    assert.equal(sent.length,0);
    access = false;
    assert.match(await actions.run({...ctx,customId}),/SendPolls/);
    access = true;
    customId = await make();
    enabled = false;
    assert.match(await actions.run({...ctx,customId}),/desactivadas/);
    enabled = true;
    customId = await make();
    now += 60001;
    assert.match(await actions.run({...ctx,customId}),/caducó/);
    assert.match(await actions.run({...ctx,customId:await make(1)}),/cancelada/);
    customId = await make();
    assert.match(await actions.run({...ctx,customId}),/completada/);
    assert.match(await actions.run({...ctx,customId}),/caducó/);
    assert.equal(sent.length,1);
    assert.equal(sent[0].poll.answers[1].text,'Mañana');
    assert.deepEqual(sent[0].allowedMentions.parse,[]);
});
test('alertas de acoso, estafas y coordinación por cuentas distintas en ventanas separadas', () => {
    let now = 1;
    const guard = createGuardian(()=>now);
    const message = (content,id,target,guildId='20') => ({content,guildId,author:{id},mentions:{users:{first:()=>target && {id:target}}}});
    assert.match(guard.detect(message('<@9> eres un idiota','2','9')).join(),/acoso/);
    assert.deepEqual(guard.detect(message('Nitro gratis https://discord.gift/test','3')),[]);
    assert.match(guard.detect(message('Nitro gratis https://premio.invalid','4')).join(),/estafa/);
    const copy = 'Lee este texto repetido por varias personas.';
    for (const id of ['5','5','6']) assert.deepEqual(guard.detect(message(copy,id)),[]);
    assert.deepEqual(guard.detect(message(copy,'7',null,'21')),[]);
    assert.match(guard.detect(message(copy,'7')).join(),/varias cuentas/);
    now += 21000;
    assert.deepEqual(guard.detect(message(copy,'8')),[]);
});

test('el canal de alertas se comprueba al publicar, sin copiar el mensaje ni enviar pings', async () => {
    const guard = createGuardian();
    let visible = true;
    const sent = [], guild = {id:'21',roles:{everyone:{}},members:{me:{}}};
    const log = {type:ChannelType.GuildText,guildId:guild.id,send:async x=>sent.push(x),
        permissionsFor:who=>({has:()=>who !== guild.roles.everyone || visible})};
    guild.channels = {cache:new Map([['25',log]])};
    await store.update(guild.id, state=>{state.guard='25';});
    const msg = {content:'Nitro gratis https://premio.invalid',guild,guildId:'21',author:{id:'9'},
        channelId:'26',url:'https://discord.com/channels/21/26/27',mentions:{users:{first:()=>null}}};
    assert.equal(privateLog(log,guild),false);
    assert.equal(await guard.inspect(msg),false);
    visible = false;
    assert.equal(await guard.inspect(msg),true);
    await guard.inspect(msg);
    assert.equal(sent.length,1);
    assert.deepEqual(sent[0].allowedMentions.parse,[]);
    assert.doesNotMatch(sent[0].content,/premio\.invalid/);
});

test('PCM a Opus y recepción limitada al participante', async () => {
    const voice = require('@discordjs/voice');
    // La CI pública no contiene la voz. Prueba el códec con una onda de control.
    const source=Buffer.alloc(48000);
    for(let n=0;n<24000;n++) source.writeInt16LE(Math.round(3000*Math.sin(n/12)),2*n);
    const audio=wav(source,24000,1);
    assert.equal(audio.toString('ascii',0,4),'RIFF');
    const pcm = stereo(audio);
    assert.ok(pcm.length > 38400 && pcm.length % 3840 === 0);
    assert.ok(pcm.some(v=>v!==0));
    const resource = voice.createAudioResource(Readable.from([pcm]),{inputType:voice.StreamType.Raw});
    const packets = [];
    for await (const packet of resource.playStream) packets.push(packet);
    assert.ok(packets.length >= 10);
    const rx = {subscribe:(id,options)=>{
        assert.equal(id,'33');
        assert.equal(options.end.duration,1350);
        return Readable.from(packets);
    }};
    const input = await capture({receiver:rx},'33',new AbortController().signal,voice);
    assert.equal(input.bytes.readUInt32LE(24),48000);
    assert.equal(input.bytes.readUInt16LE(22),2);
    const text = await transcribe(input,{audio:{transcriptions:{create:async data=>{
        assert.equal(data.file.name,'turno.wav');
        assert.equal(data.language,'es');
        return {text:'  ¿Qué hora es?  ',duration:1.5};
    }}}});
    assert.equal(text,'¿Qué hora es?');
    await assert.rejects(capture({receiver:rx},'33',AbortSignal.abort(),voice), /cancelado/);
});

test('notas de voz solo de Discord, con límites de tamaño y duración y sin redirecciones', async () => {
    const file = {url:'https://cdn.discordapp.com/attachments/1/2/voz.wav',name:'voz.wav',size:32044,duration:1};
    const request = async (_,opts)=>{
        assert.equal(opts.redirect,'error');
        return new Response(wav(Buffer.alloc(32000),16000,1));
    };
    assert.equal((await audioFile(file,request)).bytes.length,32044);
    await assert.rejects(audioFile({...file,duration:undefined},async()=>new Response(wav(Buffer.alloc(32000*91),16000,1))), /90 segundos/);
    for (const extra of [{duration:91},{size:7*1024*1024},{name:'app.zip'},{url:'https://example.org/attachments/voz.ogg'}])
        await assert.rejects(audioFile({...file,...extra}, request), /Adjunta/);
    await assert.rejects(transcribe({bytes:Buffer.alloc(5),name:'test.wav'},
        {audio:{transcriptions:{create:async()=>({duration:91,text:'Hola'})}}}),/corta/);
});

test('panel HTTP con enlace de un uso, control de origen y servidor, conflictos, revocación y expiración', async t => {
    const origin = 'https://panel.test';
    let admin = true, now = 0, cookie = '';
    const guild = {id:'35',name:'Órbita',members:{fetch:async({force})=>{
        assert.equal(force,true);
        return {permissions:{has:()=>admin}};
    }}};
    const client = {guilds:{cache:new Map([[guild.id,guild]])},options:{intents:{has:()=>false}}};
    const {server,enter} = createPanel(client,origin,{now:()=>now});
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    t.after(()=>{server.close();server.closeAllConnections();});
    const request = (route,method='GET',body,from=origin)=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+route,
        {method,headers:{origin:from,cookie,'content-type':'application/json'},body:JSON.stringify(body)});
    const issue = () => new URL(enter({...call('panel',{},true),guildId:guild.id})).hash.slice(1);
    const login = code=>request('login','POST',{code});
    assert.throws(()=>enter(call('panel')), /Administrar/);
    assert.equal((await request('guild')).status,403);
    const expired = issue();
    now += 120001;
    assert.equal((await login(expired)).status,403);
    const code = issue();
    const auth = await login(code);
    assert.equal(auth.status,200);
    const header = auth.headers.get('set-cookie');
    assert.match(header,/HttpOnly.*SameSite=Strict.*Secure/);
    cookie = header.split(';')[0];
    assert.equal((await login(code)).status,403);
    const state = await (await request('guild')).json();
    assert.deepEqual(state.config,defaults);
    const update = {guild:guild.id,original:state.config,config:{...defaults,tone:'tutora',cloud:false}};
    assert.throws(()=>validate({...defaults,tone:'constructor'}));
    assert.equal((await request('guild','PUT',update,'https://otro.test')).status,403);
    assert.equal((await request('guild','PUT',{...update,guild:'99'})).status,403);
    assert.equal((await request('guild','PUT',update)).status,200);
    assert.equal((await request('guild','PUT',update)).status,409);
    assert.deepEqual((await store.get(guild.id)).nexus,update.config);
    admin = false;
    assert.equal((await request('guild')).status,403);
    admin = true;
    assert.equal((await request('guild')).status,403);
    cookie = (await login(issue())).headers.get('set-cookie').split(';')[0];
    now += 900001;
    assert.equal((await request('guild')).status,403);
});
