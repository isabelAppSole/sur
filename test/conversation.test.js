const test = require('node:test');
const assert = require('node:assert/strict');
delete process.env.IA_LOCAL_ONLY;
delete process.env.IA_NEURAL_LOCAL;
delete process.env.DATABASE_URL;
const {createEngine} = require('../utils/assistant/engine');
const {route} = require('../utils/assistant/discord');
const ctx = {user:{id:'1'}, guildId:'2',channelId:'3',client:{commands:new Map(),user:{id:'9'}},mode:'local'};
function fixture(complete = () => assert.fail('envío externo inesperado')) {
    const engine = createEngine({memory:{get:async()=>({lessons:[]})}, ai:{enabled:()=>true,complete}});
    return async (question,changes={},reset=false)=>(await engine.ask({...ctx,...changes},{question,reset})).text;
}
test('charla local y respuestas breves encadenadas',async()=>{
    const ask=fixture();
    await ask('Hola');
    assert.match(await ask('¿Cómo estás?'), /día/);
    assert.match(await ask('bien y tú?'), /tranquilo/);
    assert.match(await ask('me gusta jugar Minecraft'), /creativo/);
    assert.match(await ask('supervivencia'), /cueva/);
    assert.match(await ask('una casa'), /ventanal/);
    assert.match(await ask('¿y tú?'), /lago/);
    assert.match(await ask('2+2'), /4/);
});
test('cambio de tema, pausa emocional y despedida',async()=>{
    const ask=fixture();
    assert.match(await ask('estoy triste'), /contarme/);
    assert.match(await ask('sí'), /pasó/);
    assert.match(await ask('me fue mal en el colegio'), /desahogarte/);
    assert.match(await ask('cambiemos de tema'), /videojuego/);
    assert.match(await ask('Minecraft'), /creativo/);
    assert.match(await ask('gracias'), /De nada|cuando quieras/i);
    assert.match(await ask('hasta mañana'), /vemos/);
});
test('el tema temporal respeta los límites de la sesión',async()=>{
    const ask=fixture();
    await ask('me gusta Minecraft');
    for(const change of [{private:true},{user:{id:'4'}},{channelId:'5'}])
        assert.doesNotMatch(await ask('supervivencia',change),/cueva/);
    assert.doesNotMatch(await ask('supervivencia',{},true),/cueva/);
});
test('Groq conserva su propio diálogo y el modo local responde ante una caída',async()=>{
    const calls=[];
    const ask=fixture(async messages=>{
        calls.push(messages);
        if(calls.length===3) throw Object.assign(new Error('privado'),{status:503});
        return 'respuesta de prueba';
    });
    await ask('me gusta Minecraft');
    await ask('hoy fui a un concierto',{mode:'auto'});
    await ask('y tú?',{mode:'auto'});
    assert.equal(calls[1][1].content,'hoy fui a un concierto');
    assert.doesNotMatch(JSON.stringify(calls),/Minecraft/);
    assert.match(await ask('estoy aburrido',{mode:'auto'}),/videojuego/);
});
test('continuar una respuesta de Soledad fuera del canal conserva el modo local',()=>{
    const msg={...ctx,content:'bien y tú',author:ctx.user,reference:{messageId:'4'},mentions:{users:new Map(),repliedUser:{id:'9'}}};
    assert.equal(route(msg,null),null);
    assert.equal(route(msg,null,true).mode,'local');
    assert.equal(route({...msg,mentions:{users:new Map(),repliedUser:{id:'7'}}},null,true),null);
});
test('respuestas de una palabra tras un saludo y cambio a cálculo',async()=>{
    const ask=fixture();
    await ask('hola');
    assert.match(await ask('dale'),/tiempo libre/);
    assert.match(await ask('música'),/canción/);
    assert.match(await ask('calcula 2+2'),/4/);
});
