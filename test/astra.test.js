const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {randomBytes}=require('node:crypto');
delete process.env.DATABASE_URL;
const {createPanel}=require('../utils/nexus/panel');
const {synthesize,wav,stereo}=require('../utils/nexus/voice');
const astra=require('../utils/nexus/astra');

test('Astra · acceso del dueño, entrega única, WAV y cancelación',async t=>{
    const owner='123456789123456789';
    process.env.ASTRA_USER_ID=owner;
    process.env.ASTRA_SECRET=randomBytes(36).toString('base64url');
    const {server}=createPanel({},'http://127.0.0.1');
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    t.after(()=>{server.closeAllConnections(); server.close();});
    const post=(path,body,secret=process.env.ASTRA_SECRET)=>fetch('http://127.0.0.1:'+server.address().port+'/astra/'+path,{
        method:'POST',headers:{authorization:'Bearer '+secret},body});
    assert.equal(astra.allowed('other'),false);
    await assert.rejects(synthesize('hola',owner),/lector/);
    assert.equal((await post('next',null,'invalid')).status,404);
    const waiting=post('next');
    for(let i=0; i<100 && !astra.status(owner).includes('· lector conectado');i++)
        await new Promise(r=>setTimeout(r,10));
    const result=synthesize('Hola, **Soledad**',owner);
    const job=await (await waiting).json();
    assert.equal(job.text,'Hola, Soledad');
    const bytes=wav(Buffer.alloc(4800),24000,1);
    assert.equal((await post(job.id,bytes,'wrong')).status,404);
    assert.equal((await post(job.id,bytes)).status,204);
    assert.deepEqual(await result,bytes);
    assert.ok(stereo(await result).length>4800);
    assert.equal((await post(job.id,bytes)).status,404);
    const controller=new AbortController();
    const stopped=synthesize('otra prueba',owner,controller.signal);
    controller.abort();
    await assert.rejects(stopped,/cancelada/);
    const invalid=assert.rejects(synthesize('hola',owner),/no pudo/);
    const next=await (await post('next')).json();
    assert.equal((await post(next.id,Buffer.alloc(400))).status,422);
    await invalid;
});
