const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {synthesize,wav}=require('../utils/nexus/voice');
const astra=require('../utils/nexus/astra');
const bundle=path.resolve(__dirname,'../astra-local/astra');

test('Astra · acceso público, sin servicio remoto y con validación de audio',async()=>{
    assert.equal(astra.allowed('a'),true);
    assert.equal(astra.allowed('b'),true);
    const packet=wav(Buffer.alloc(4800),24000,1);
    assert.ok(astra.validAudio(packet));
    assert.ok(!astra.validAudio(packet.subarray(1)));
    assert.ok(!astra.validAudio(wav(Buffer.alloc(4800),48000,2)));
    await assert.rejects(synthesize('token=ejemplo','a'),/sensibles/);
    const response={writeHead(code){assert.equal(code,404);},end(){}};
    astra.handle({},response);
});
test('Astra · una síntesis, cancelación, recuperación y detección automática',async t=>{
    delete process.env.ASTRA_LOCAL_EXEC;
    if(!fs.existsSync(bundle)){
        await assert.rejects(synthesize('Hola','a'),/paquete privado|Linux x64/);
        assert.match(astra.status(),/paquete privado|Linux x64/);
        return;
    }
    const controller=new AbortController();
    const running=synthesize('Hola, soy Soledad.','a',controller.signal);
    await assert.rejects(synthesize('Segunda lectura','b'),/otro texto/);
    controller.abort();
    await assert.rejects(running,/cancelada/);
    assert.equal(process.env.ASTRA_LOCAL_EXEC,bundle);
    const answer=await synthesize('Hola, soy Soledad.','b');
    assert.ok(astra.validAudio(answer) && answer.length>24000);
    assert.match(astra.status(),/comprobada/);
});
