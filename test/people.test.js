const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
for(const k of ['DATABASE_URL','GROQ_API_KEY','IA_LOCAL_ONLY','IA_NEURAL_LOCAL']) delete process.env[k];
const {createEngine}=require('../utils/assistant/engine');
const {createStore}=require('../utils/assistant/store');
const {route}=require('../utils/assistant/discord');
const id='123456789123456789', other='234567891234567891';
async function setup(t) {
    const folder=await fs.mkdtemp(path.join(os.tmpdir(),'sole-users-'));
    t.after(()=>fs.rm(folder,{recursive:true,force:true}));
    const store=createStore({folder});
    const members=new Map();
    const guild={id:'11',memberCount:1,members:{cache:members,fetch:async({user,force})=>{
        assert.equal(force,true);
        return members.get(user);
    }}};
    const add=(name,key=id)=>members.set(key,{guild,id:key,user:{username:'player'+key.at(-1)},displayName:name});
    add('Estrella');
    const ctx={guild,guildId:guild.id,user:{id:'333'},member:{permissions:{has:()=>true}},channelId:'8',client:{commands:new Map(),user:{id:'9'}},mode:'auto'};
    const web=[],cloud=[];
    let time=100;
    function start(memory=store) {
        const engine=createEngine({memory,now:()=>time,ai:{enabled:()=>true,complete:async messages=>{cloud.push(messages);return 'cloud';}},
            wiki:async name=>{web.push(name);return 'wiki '+name;}});
        return async(question,changes={})=>(await engine.ask({...ctx,...changes},{question})).text;
    }
    return {ctx,store,ask:start(),add,members,web,cloud,restart:()=>start(createStore({folder})),tick:()=>time+=301000};
}
test('Sasha · aprendizaje explícito, persistencia, aislamiento y salida del servidor',async t=>{
    const {ask,store,members,restart,cloud,ctx}=await setup(t);
    assert.match(await ask('oye qn es Sasha?'),/mención o ID/);
    assert.match(await ask('<@'+id+'> organiza partidas'),/Guardo.*Sasha.*Estrella/);
    assert.equal((await store.get('11')).people,undefined);
    assert.match(await ask('guardar'),/Guardé/);
    const again=restart();
    assert.match(await again('quien es Sasha',{user:{id:'22'}}),/organiza partidas/);
    assert.doesNotMatch(await again('quien es Sasha',{guildId:'12',guild:{...ctx.guild,id:'12'}}),/organiza partidas/);
    members.delete(id);
    assert.doesNotMatch(await again('quien es Sasha'),/organiza partidas/);
    assert.equal(cloud.length,0);
});
test('Taylor, Taylos Swift, nombres iguales y aclaraciones',async t=>{
    const {ask,add,cloud,web}=await setup(t);
    add('Taylor');
    assert.match(await ask('oye qn es Taylor?'),/Taylor Swift.*Taylor.*servidor/);
    assert.match(await ask('la de aquí'),/player9/);
    assert.match(await ask('kien ez Taylos Swift'),/Taylor Swift/);
    assert.match(await ask('la cantante'),/country/);
    assert.match(await ask('buscar en Wikipedia'),/wiki Taylor Swift/);
    assert.deepEqual(web,['Taylor Swift']);
    add('Taylor',other);
    assert.match(await ask('quién es Taylor'),/varias/);
    assert.match(await ask('<@'+other+'>'),/player1/);
    assert.equal(cloud.length,0);
});
test('nunca guardar a partir de un ID ajeno, permisos perdidos o dato sensible',async t=>{
    const {ask,store,cloud}=await setup(t);
    await ask('qn es Sasha');
    assert.match(await ask(other),/No pude comprobar/);
    await ask('qn es Sasha');
    assert.match(await ask('ID '+id+' organiza partidas'),/Guardo/);
    assert.match(await ask('guardar',{member:null}),/No guardé/);
    await ask('qn es Sasha');
    assert.match(await ask(id+' correo@example.org'),/No guardé/);
    assert.equal((await store.get('11')).people,undefined);
    assert.equal(cloud.length,0);
});
test('ficha propia, borrado, pausa y confirmación vencida',async t=>{
    const {ask,store,tick}=await setup(t);
    const self={member:null,user:{id}};
    await ask('qn es Estrella',self);
    await ask('dato: organiza juegos',self);
    await ask('guardar',self);
    assert.match(await ask('qn es Estrella'),/organiza juegos/);
    await store.update('11',s=>s.paused=true);
    assert.doesNotMatch(await ask('qn es Estrella'),/organiza juegos/);
    await store.update('11',s=>s.paused=false);
    await ask('borra mi ficha',self);
    assert.equal((await store.get('11')).people.length,0);
    await ask('qn es Sasha');
    await ask(id);
    tick();
    await ask('guardar');
    assert.equal((await store.get('11')).people.length,0);
});
test('el canal permite menciones de identificación y omite otras conversaciones',async t=>{
    const {ctx}=await setup(t);
    const msg={...ctx,author:ctx.user,mentions:{users:new Map([[id,{}]])},content:'oye qn es <@'+id+'>?'};
    const config={id:'8',mode:'auto'};
    assert.ok(route(msg,config));
    msg.content='<@'+id+'> organiza juegos';
    assert.equal(route(msg,config),null);
    assert.ok(route(msg,config,false,true));
    assert.equal(route(msg,null,false,true),null);
});
test('ID escrito en lenguaje natural y consulta de alias con errata',async t=>{
    const {ask,cloud}=await setup(t);
    await ask('oye qn es Sasha');
    assert.match(await ask('Sasha es <@'+id+'> coordina torneos'),/Guardo/);
    await ask('guardar');
    assert.match(await ask('qn es Sahsa'),/Quisiste/);
    assert.match(await ask('sí'),/coordina torneos/);
    assert.match(await ask('quién es <@'+id+'>'),/coordina torneos/);
    assert.equal(cloud.length,0);
});
test('conocimiento local con erratas, ejemplos y búsqueda solo a petición',async t=>{
    const {ask,web,cloud}=await setup(t);
    assert.match(await ask('oye q ez fotosintseis'),/Fotosíntesis/);
    assert.match(await ask('dame un ejemplo'),/hoja/);
    assert.match(await ask('quien fue Albert Einstein'),/relatividad/);
    assert.match(await ask('cuéntame más'),/Wikipedia/);
    assert.equal(web.length,0);
    await ask('buscar en Wikipedia');
    assert.deepEqual(web,['Albert Einstein']);
    assert.equal(cloud.length,0);
});
test('en Local las aclaraciones no contactan a Wikipedia ni Groq',async t=>{
    const {ask,web,cloud}=await setup(t);
    const local={mode:'local'};
    assert.match(await ask('¿Quién es la cantante Taylor Swift?',local),/country/);
    await assert.rejects(ask('buscar en Wikipedia',local),/externa/);
    assert.deepEqual([web,cloud],[[],[]]);
});
