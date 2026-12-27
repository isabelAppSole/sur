// Síntesis exclusivamente local; el lector remoto está deshabilitado.
const {spawn} = require('node:child_process');

const {InputError,sensitive} = require('../assistant/store');
const allowed = user => !!user;
function status(user) {
    if (!allowed(user)) return 'voz no disponible';
    return process.env.ASTRA_LOCAL_EXEC ? 'Astra · motor local configurado (sin verificar)' : 'Astra · falta instalar el motor local';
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
    if (!process.env.ASTRA_LOCAL_EXEC) throw new InputError('La voz clonada de Astra necesita instalar el motor local en el alojamiento (ASTRA_LOCAL_EXEC).');
    return localRender(text,signal);
}
function validAudio(b) {
    return b.length>44 && b.length%2===0 && b.toString('ascii',0,4)==='RIFF' &&
        b.toString('ascii',8,16)==='WAVEfmt ' && b.readUInt32LE(16)===16 &&
        b.readUInt16LE(20)===1 && b.readUInt16LE(22)===1 && b.readUInt32LE(24)===24000 &&
        b.readUInt16LE(34)===16 && b.toString('ascii',36,40)==='data' &&
        b.readUInt32LE(40)===b.length-44 && b.readUInt32LE(4)===b.length-8;
}
async function handle(req,res) {
    res.writeHead(404, {'Cache-Control':'no-store'});
    res.end();
}
module.exports={handle,status,allowed,render};
