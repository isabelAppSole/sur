// La referencia y el modelo permanecen en el equipo del dueño.
// Un único turno en RAM. El lector no necesita el token de Discord.
const {spawn} = require('node:child_process');
const {randomUUID,timingSafeEqual} = require('node:crypto');
const {InputError,sensitive} = require('../assistant/store');
let waiting, job, lastSeen = 0;
// Public playback is authorized by the voice owner; the reader secret stays private.
const allowed = user => !!user;
const configured = () => /^[A-Za-z0-9_-]{40,128}$/.test(process.env.ASTRA_SECRET || '');
function status(user) {
    if (!allowed(user)) return 'voz estándar';
    if (process.env.ASTRA_LOCAL_EXEC) return 'Astra · sintetizador local configurado (sin verificar)';
    if (!configured()) return 'Astra · falta configurar el secreto';
    return Date.now()-lastSeen < 35000 ? 'Astra · lector conectado' : 'Astra · lector desconectado';
}
function finish(error,audio) {
    if (!job) return;
    const current = job;
    job = null;
    clearTimeout(current.timer);
    current.signal?.removeEventListener('abort',current.cancel);
    if (error) current.reject(new InputError(error));
    else current.resolve(audio);
}
function send(res,code,body='') {
    res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(body);
}
function dispatch() {
    if (!job || job.sent || !waiting || waiting.destroyed) return;
    job.sent = true;
    send(waiting,200,JSON.stringify({id:job.id,text:job.text}));
    waiting = null;
}
let localBusy = false;
async function localRender(text, signal) {
    if (localBusy) throw new InputError('Astra está leyendo otro texto.');
    signal?.throwIfAborted();
    localBusy = true;
    try {
        return await new Promise((resolve,reject) => {
            const child = spawn(process.env.ASTRA_LOCAL_EXEC, [], {stdio:['pipe','pipe','ignore'], signal, timeout:120000, killSignal:'SIGKILL'});
            const chunks = []; let size = 0;
            child.stdin.on('error',()=>{});
            child.stdout.on('data', chunk => { size += chunk.length; if(size > 3000000) child.kill('SIGKILL'); else chunks.push(chunk); });
            child.once('error',()=>reject(new InputError('No pude iniciar el sintetizador local de Astra.')));
            child.once('close', code => { const audio = Buffer.concat(chunks); if(code !== 0 || size > 3000000 || !validAudio(audio)) reject(new InputError('Astra local no produjo audio compatible.')); else resolve(audio); });
            child.stdin.end(text, 'utf8');
        });
    } finally { localBusy = false; }
}
async function render(text,signal) {
    if (sensitive(text)) throw new InputError('Oculta los datos sensibles antes de usar la voz personal.');
    if (process.env.ASTRA_LOCAL_EXEC) return localRender(text,signal);
    if (!configured()) throw new InputError('Revisa ASTRA_SECRET en el alojamiento.');
    if (sensitive(text)) throw new InputError('Oculta los datos sensibles antes de usar la voz personal.');
    if (job) throw new InputError('Astra está leyendo otro texto. Espera a que termine.');
    if (!waiting && Date.now()-lastSeen>35000) throw new InputError('Abre el lector de Astra en tu PC. Comprueba /nexus estado.');
    signal?.throwIfAborted();
    return new Promise((resolve,reject)=>{
        const cancel=()=>finish('Lectura cancelada.');
        job={id:randomUUID(),text,resolve,reject,cancel,signal,
            timer:setTimeout(()=>finish('Astra tardó demasiado. Prueba con un texto más corto.'),60000)};
        signal?.addEventListener('abort',cancel,{once:true});
        dispatch();
    });
}
function validAudio(b) {
    return b.length>44 && b.length%2===0 && b.toString('ascii',0,4)==='RIFF' &&
        b.toString('ascii',8,16)==='WAVEfmt ' && b.readUInt32LE(16)===16 &&
        b.readUInt16LE(20)===1 && b.readUInt16LE(22)===1 && b.readUInt32LE(24)===24000 &&
        b.readUInt16LE(34)===16 && b.toString('ascii',36,40)==='data' &&
        b.readUInt32LE(40)===b.length-44 && b.readUInt32LE(4)===b.length-8;
}
async function handle(req,res) {
    const key=Buffer.from(req.headers.authorization || '');
    const expected=Buffer.from('Bearer '+process.env.ASTRA_SECRET);
    if (req.method!=='POST' || !configured() || key.length!==expected.length || !timingSafeEqual(key,expected))
        return send(res,404);
    if (req.url==='/astra/next') {
        if (waiting) return send(res,409);
        lastSeen=Date.now();
        waiting=res;
        const timer=setTimeout(()=>send(res,204),12000);
        res.once('close',()=>{clearTimeout(timer);if(waiting===res) waiting=null;});
        return dispatch();
    }
    if (!job?.sent || req.url!=='/astra/'+job.id) return send(res,404);
    const current=job, parts=[];
    let size=0;
    for await (const chunk of req) {
        size+=chunk.length;
        if(size>3000000) {
            if (job===current) finish('El audio de Astra es demasiado largo.');
            return send(res,413);
        }
        parts.push(chunk);
    }
    if (job!==current) return send(res,410);
    const audio=Buffer.concat(parts);
    if (!validAudio(audio)) {
        finish('Astra no pudo preparar la voz. Comprueba el lector.');
        return send(res,422);
    }
    finish(null,audio);
    send(res,204);
}
module.exports={handle,status,allowed,render};
