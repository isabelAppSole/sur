const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'sole-chat-'));
after(() => fs.rmSync(folder, { force: true, recursive: true }));
for (const variable of ['DATABASE_URL','GROQ_API_KEY','IA_LOCAL_ONLY']) delete process.env[variable];
process.env.IA_DATA_DIR = folder;
process.env.IA_LIBRARY_PATH = path.join(folder, 'library.jsonl');
fs.writeFileSync(process.env.IA_LIBRARY_PATH, '{"title":"Minerales azules","text":"El lapislázuli es azul."}\n');

// Los módulos históricos crean tablas al importarse. Nunca tocar una BD o API real.
const pg = require('pg');
pg.Pool.prototype.query = pg.Client.prototype.query = async () => ({rows:[]});
pg.Client.prototype.connect = async () => {};
const { Collection, ChannelType } = require('discord.js');
const { store, teach } = require('../utils/assistant/store');
const { engine } = require('../utils/assistant/engine');
const { handleMessage } = require('../utils/assistant/discord');
const events = require('../events/interactionCreate');
const user = { id: '22', username: 'Sol' };
const client = { user: { id:'500' }, commands:new Collection() };
const commandFiles = fs.readdirSync(path.join(__dirname, '../commands')).filter(f => f.endsWith('.js'));
for (const file of commandFiles) {
    const command = require('../commands/' + file);
    client.commands.set(command.data.name, command);
}
let counter = 0;
function interaction(name, options = {}) {
    const replies = [];
    return {
        id:String(++counter), guildId:'44', channelId:'55', user, client, replies, commandName:name, createdTimestamp:Date.now(),
        isChatInputCommand:()=>true, isButton:()=>false, isStringSelectMenu:()=>false,
        memberPermissions:{has:()=>true},
        options: { getString:k=>options[k], getSubcommand:()=>options.sub, getInteger:k=>options[k],
            getBoolean:k=>options[k], getChannel:()=>null, getAttachment:()=>null },
        deferReply: async r => replies.push(r), editReply:async r => replies.push(r), reply:async r => replies.push(r),
    };
}

test('todos los comandos cargan sin claves, caben por ámbito y generan esquemas válidos', () => {
    const global = [], guild = [];
    for (const cmd of client.commands.values()) {
        const schema = cmd.data.toJSON();
        (cmd.guildOnly ? guild : global).push(schema.name);
        if (cmd.alias) global.push(cmd.alias);
    }
    assert.equal(client.commands.size, commandFiles.length);
    assert.ok(global.length <= 100);
    assert.equal(new Set(global).size, global.length);
    assert.deepEqual(guild.sort(), ['aqui','memoria','nexus']);
    assert.ok(global.includes('ai') && global.includes('ia'));
    assert.ok(commandsHelp().fields.length <= 25);
    function commandsHelp() { return client.commands.get('ayuda').createCategoryEmbed('utils', new Map()).toJSON(); }
});

test('Corregir abre un formulario privado, valida autor y deja la respuesta fuera del chat público', async () => {
    const { profiles } = require('../utils/nexus/preferences');
    const guildId = '115';
    await profiles.set(guildId,user.id,{consent:true});
    const question = '¿Qué día toca pintura?';
    const ask = {...interaction('ia',{pregunta:question,privado:true}),guildId};
    await events.execute(ask);
    const buttons = ask.replies[1].components[1].toJSON().components;
    let modal;
    const press = {...interaction(''),guildId,isButton:()=>true,
        customId:buttons.find(b=>b.label==='Corregir').custom_id, showModal:m=>{modal=m.toJSON();}};
    await events.execute(press);
    assert.equal(modal.components[0].components[0].value,question);
    const submit = () => ({...interaction(''),guildId,isModalSubmit:()=>true,customId:modal.custom_id,
        fields:{getTextInputValue:k=>k==='question'?question:'Cada jueves.'}});
    await events.execute({...submit(),user:{id:'33'}});
    assert.equal((await profiles.read(guildId,user.id)).lessons.length,0);
    const accepted = submit();
    await events.execute(accepted);
    assert.equal(accepted.replies[0].flags,64);
    assert.equal((await profiles.read(guildId,user.id)).lessons[0].a,'Cada jueves.');
    for (const privado of [true,false]) {
        const follow = {...interaction('ia',{pregunta:question,privado}),guildId};
        await events.execute(follow);
        assert.equal(follow.replies[1].content.includes('Cada jueves.'),privado);
    }
});

test('el alias /ai y los botones correctos mantienen la privacidad del comando', async () => {
    const i = interaction('ai', { pregunta:'¿Cómo uso /welcomeset?', privado:true });
    await events.execute(i);
    assert.equal(i.replies[0].flags, 64);
    const row = i.replies[1].components[0].toJSON();
    const follow = { ...interaction(''), customId:row.components[0].custom_id, isButton:()=>true };
    await events.execute(follow);
    assert.equal(follow.replies[0].flags, 64);
    assert.match(follow.replies[1].content,/Administrator/);
    const clear = { ...interaction(''), customId:follow.replies[1].components[0].toJSON().components.at(-1).custom_id, isButton:()=>true };
    await events.execute(clear);
    assert.match(clear.replies[0].content,/Olvidé/);
    assert.equal(engine.stats('44').total,0);
});

test('la administración enseña, enumera y borra con confirmación explícita', async () => {
    const run = async (sub, options) => {
        const i = interaction('memoria',{sub,...options});
        await events.execute(i);
        return i.replies.at(-1);
    };
    assert.match(await run('ensenar',{pregunta:'Hora de carreras',respuesta:'Mañana al mediodía'}),/Guardé/);
    assert.match((await run('lista')).content,/Hora de carreras/);
    await run('borrar', {confirmar:'no'});
    assert.equal((await store.get('44')).lessons.length,1);
    await run('pausar');
    assert.equal((await store.get('44')).paused,true);
    await run('reanudar');
    await run('borrar', {confirmar:'BORRAR'});
    assert.equal((await store.get('44')).lessons.length,0);
});

test('canal local, anuncio, activación y pausa a través de los eventos de Discord', async () => {
    const sent = [];
    const channel = { id:'55', guildId:'44', type:ChannelType.GuildText, permissionsFor:()=>({has:()=>true}),
        send:async p=>sent.push(p),sendTyping:async()=>{} };
    const guild = { members:{ me:{} } };
    const activate = { ...interaction('aqui'), guild, channel };
    await events.execute(activate);
    assert.match(sent[0].content,/modo local/);
    const msg = { ...activate, author:user, content:'tira dos dados', mentions:{users:new Collection()}, reply:async p=>sent.push(p) };
    await require('../events/messageCreate').execute(msg);
    assert.match(sent[1].content,/2d6/);
    await events.execute(interaction('aqui',{accion:'pausar'}));
    assert.equal(await handleMessage(msg),false);
    await events.execute(interaction('aqui',{accion:'eliminar'}));
    assert.equal((await store.get('44')).channel,null);
});

test('una pregunta ambigua se aclara con un número sin llamar a un proveedor', async () => {
    await store.update('77',s => {
        teach(s,'Horario del torneo infantil','Lunes');
        teach(s,'Horario del torneo juvenil','Martes');
    });
    const ctx = {client, user, guildId:'77', channelId:'11',mode:'local'};
    const result = await engine.ask(ctx,{question:'Horario del torneo'});
    assert.match(result.text,/Responde con el número/);
    assert.equal((await engine.ask(ctx,{question:'la segunda'})).text,'Martes');
});

test('biblioteca JSONL, resumen y búsqueda por línea sin transmitir archivos', async () => {
    const ctx = {client,user,guildId:'88',channelId:'11',mode:'local'};
    const local = await engine.ask(ctx,{question:'Minerales azules'});
    assert.match(local.text,/lapislázuli/);
    const attachment = {text:'const x = 1;\nconst usuario = "Sol";\nconst y = 2;'};
    assert.match((await engine.ask(ctx,{question:'busca usuario',attachment})).text,/L2 · const usuario/);
    assert.match((await engine.ask(ctx,{question:'resume',attachment})).text,/Ideas principales/);
    assert.doesNotMatch(JSON.stringify(engine.current(ctx)),/const usuario/);
});
