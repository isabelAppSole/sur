const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
for (const name of ['DATABASE_URL','IA_STORAGE','GROQ_API_KEY','IA_LOCAL_ONLY','IA_LIBRARY_PATH']) delete process.env[name];

const {createStore,teach} = require('../utils/assistant/store');
const {createEngine} = require('../utils/assistant/engine');
const {installSchema} = require('../utils/postgres');
const ctx = {guildId:'10',channelId:'20',user:{id:'30'},client:{commands:new Map()},mode:'local'};
const denied = () => Object.assign(new Error('permission denied for schema public'),{code:'42501'});
async function temporary(t) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(),'sole-startup-'));
    t.after(()=>fs.rm(dir,{force:true,recursive:true}));
    return dir;
}

test('base nueva sin CREATE · disco persistente, cálculo local y modo Estudio',async t=>{
    const folder = await temporary(t);
    const pool = {query:async sql=>{
        if (sql.includes('CREATE TABLE')) throw denied();
        if (sql.includes('pg_catalog.pg_class')) return {rows:[{visible:false,present:false}]};
        assert.fail('Operación inesperada en PostgreSQL');
    }};
    const memory = createStore({folder,pool,autoLocal:true});
    await Promise.all([memory.ensure(),memory.get('10')]);
    assert.equal(memory.storage,'disco local');
    const calls=[];
    const engine = createEngine({memory,ai:{enabled:()=>true,complete:async m=>{calls.push(m);return 'Listo';}}});
    const first=await engine.ask(ctx,{question:'2+2'});
    assert.match(first.text,/4/);
    assert.equal(calls.length,0);
    const second=await engine.ask({...ctx,mode:'estudio'},{question:'Explica la luz.'});
    assert.equal(second.kind,'Groq');
    assert.equal(calls.length,1);
    assert.equal(calls[0].length,2);
    await memory.update('10',s=>teach(s,'Horario','Cada martes'));
    const reboot=createStore({folder,pool:{query:async()=>assert.fail('No cambiar de almacén al reiniciar')},autoLocal:true});
    assert.equal((await reboot.get('10')).lessons[0].a,'Cada martes');
});

test('si la tabla ya existe, no se intenta crearla de nuevo',async t=>{
    const folder=await temporary(t);
    const pool={query:async sql=>{
        assert.ok(!sql.includes('CREATE TABLE'));
        if (sql.includes('to_regclass')) return {rows:[{visible:true,present:true}]};
        return {rows:[{state:{paused:true,lessons:[]}}]};
    }};
    const memory=createStore({folder,pool,autoLocal:true});
    assert.equal((await memory.get('10')).paused,true);
    assert.equal(memory.storage,'PostgreSQL');
    assert.deepEqual(await fs.readdir(folder),[]);
});

test('datos inaccesibles o fallo de red · conserva el cálculo local y evita la nube y la escritura',async t=>{
    const folder=await temporary(t);
    for (const query of [
        async()=>{throw denied();},
        async()=>{throw new Error('timeout');},
        async()=>({rows:[{visible:false,present:true}]}),
        async sql=>{if (sql.includes('to_regclass')) return {rows:[{visible:true,present:true}]}; throw denied();},
    ]) {
        const memory=createStore({folder,pool:{query},autoLocal:true});
        let cloud=0;
        const engine=createEngine({memory,ai:{enabled:()=>true,complete:async()=>{cloud++;}}});
        const result=await engine.ask(ctx,{question:'2+2'});
        assert.match(result.text,/4/);
        assert.match(result.kind,/sin memoria/);
        const other=await engine.ask({...ctx,mode:'estudio'},{question:'¿Qué es el calor?'});
        assert.match(other.text,/pausado los envíos/);
        assert.equal(cloud,0);
        assert.equal(engine.current(ctx),null);
        await assert.rejects(memory.update('10',s=>{s.paused=false;}));
        assert.deepEqual(await fs.readdir(folder),[]);
    }
});

test('errores del proveedor diferenciados sin devolver la información privada',async()=>{
    for (const [status, pattern] of [[401,/401/],[403,/403/],[404,/404/],[429,/límite/],[503,/disponible/]]) {
        const error = Object.assign(new Error('dato confidencial'),{status});
        const engine=createEngine({memory:{get:async()=>({paused:false,lessons:[]})},
            ai:{enabled:()=>true,complete:async()=>{throw error;}}});
        await assert.rejects(engine.ask({...ctx,mode:'estudio'},{question:'Explica el espectro.'}),
            e=>pattern.test(e.message)&&!e.message.includes('confidencial'));
    }
});

test('esquema del rol solo para base vacía con permisos y ruta predeterminada',async()=>{
    const role={writable:false,can_create:true,empty:true,path:'"$user", public'};
    for (const diff of [{},{writable:true},{can_create:false},{empty:false},{path:'public'}]) {
        const queries=[];
        await installSchema({query:async sql=>{
            queries.push(sql);
            if(sql.includes('has_schema_privilege')) return {rows:[{...role,...diff}]};
            if(sql.includes('AS selected')) return {rows:[{selected:true}]};
        }});
        assert.equal(queries.some(sql=>sql.startsWith('CREATE SCHEMA')),Object.keys(diff).length===0);
        assert.ok(!queries.some(sql=>sql.includes('GRANT ')));
        assert.equal(queries.at(-1),'COMMIT');
    }
    const sqls=[];
    await assert.rejects(installSchema({query:async sql=>{
        sqls.push(sql);
        if(sql.includes('has_schema_privilege')) return {rows:[{...role,can_create:false}]};
        if(sql.includes('CREATE TABLE')) throw denied();
    }}),{code:'42501'});
    assert.equal(sqls.at(-1),'ROLLBACK');
});

test('cargar /cita no carga bibliotecas nativas y las cuatro tarjetas generan PNG',async t=>{
    const axios=require('axios');
    const native=require.resolve('@napi-rs/canvas');
    require('../commands/cita');
    assert.equal(require.cache[native],undefined);
    const {createCanvas}=require('../utils/graphics');
    const avatar=createCanvas(64,64).toBuffer('image/png');
    t.mock.method(axios,'get',async()=>({data:avatar}));
    const cards = [
        [1100,()=>require('../utils/quote').generateQuoteImage('Hola','Sol','avatar')],
        [800,()=>require('../utils/welcomeImage').generateWelcomeImage({username:'Sol',avatarUrl:'avatar',memberCount:15})],
        [900,()=>require('../utils/shipImage').generateShipImage('a','b',85)],
        [600,()=>require('../utils/tweetImage').generateTweetImage({displayName:'Sol',username:'sol',avatarUrl:'avatar',
            content:'Hola',likes:10,retweets:3,views:20,timestamp:'Hoy'})],
    ];
    for (const [width,generate] of cards) {
        const bytes=await generate();
        assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a');
        assert.equal(bytes.readUInt32BE(16),width);
        assert.ok(bytes.length>1000);
    }
});

test('modelo neuronal local · diagnóstico sin exponer la consulta ni la respuesta', async t => {
    const neural = require('../utils/assistant/neural');
    const previous = process.env.IA_NEURAL_LOCAL;
    t.after(() => {
        if (previous === undefined) delete process.env.IA_NEURAL_LOCAL;
        else process.env.IA_NEURAL_LOCAL = previous;
    });
    process.env.IA_NEURAL_LOCAL = 'false';
    assert.match(neural.status(), /desactivado/);
    process.env.IA_NEURAL_LOCAL = 'true';
    const request = t.mock.method(global, 'fetch', async () => new Response(null, {status:503}));
    assert.equal(await neural.complete('consulta privada'), null);
    assert.match(neural.status(), /503/);
    request.mock.mockImplementation(async () => Response.json({choices:[{message:{content:'respuesta privada'}}]}));
    assert.equal(await neural.complete('consulta privada'), 'respuesta privada');
    assert.match(neural.status(), /respondió/);
    assert.doesNotMatch(neural.status(), /privada/);
});
