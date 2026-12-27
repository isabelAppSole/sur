// Un proceso efímero, una sola inferencia en CPU. Nunca se envían tokens al hijo.
const {spawn} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {InputError,sensitive} = require('../assistant/store');
const home = path.resolve(__dirname,'../../astra-local');
const bundled = path.join(home,'astra');
const resources = ['tokenizer.model','state.dat','libonnxruntime.so.1',
    ...['flow_lm_main','flow_lm_flow','mimi_decoder','text_conditioner'].flatMap(n=>[n+'.onnx',n+'.bin'])];
let busy = false, tested = false;

function executable() {
    const cmd = process.env.ASTRA_LOCAL_EXEC?.trim();
    if (cmd && path.resolve(cmd)!==bundled && !fs.existsSync(bundled)) return path.resolve(cmd);
    if (process.platform!=='linux' || process.arch!=='x64') throw new InputError('El paquete de Astra requiere Linux x64.');
    if (![...resources,'astra'].every(f=>fs.existsSync(path.join(home,f))))
        throw new InputError('Extrae el paquete privado astra-local junto a index.js. Faltan archivos del lector.');
    try {
        fs.accessSync(bundled,fs.constants.X_OK);
    } catch {
        try { fs.chmodSync(bundled,0o700); fs.accessSync(bundled,fs.constants.X_OK); }
        catch { throw new InputError('El alojamiento no permite ejecutar astra-local/astra. Revisa sus permisos.'); }
    }
    process.env.ASTRA_LOCAL_EXEC = bundled;
    return bundled;
}
function status() {
    try {
        fs.accessSync(executable(),fs.constants.X_OK);
        return 'Astra local · '+(busy?'leyendo':tested?'síntesis comprobada':'instalado · prueba /nexus leer');
    } catch (err) { return err instanceof InputError ? err.message : 'Comprueba ASTRA_LOCAL_EXEC.'; }
}
function validAudio(b) {
    return b.length>44 && b.length%2===0 && b.toString('ascii',0,4)==='RIFF' &&
        b.toString('ascii',8,16)==='WAVEfmt ' && b.readUInt32LE(16)===16 &&
        b.readUInt16LE(20)===1 && b.readUInt16LE(22)===1 && b.readUInt32LE(24)===24000 &&
        b.readUInt16LE(34)===16 && b.toString('ascii',36,40)==='data' &&
        b.readUInt32LE(40)===b.length-44 && b.readUInt32LE(4)===b.length-8;
}
async function render(text,signal) {
    if (!text?.trim() || sensitive(text)) throw new InputError('Elige texto sin datos sensibles.');
    if (busy) throw new InputError('Astra está leyendo otro texto. Espera a que termine.');
    signal?.throwIfAborted();
    const cmd = executable();
    busy = true;
    try {
        return await new Promise((resolve,reject)=>{
            const child = spawn(cmd,[],{
                cwd:path.dirname(cmd),stdio:['pipe','pipe','pipe'],timeout:120000,killSignal:'SIGKILL',
                env:{PATH:process.env.PATH,LANG:'C.UTF-8',OMP_NUM_THREADS:'1',OPENBLAS_NUM_THREADS:'1',
                    MKL_NUM_THREADS:'1',MALLOC_ARENA_MAX:'1',ASTRA_MODEL_DIR:process.env.ASTRA_MODEL_DIR || home}
            });
            let size=0, diag='', failed=false;
            const chunks=[];
            const abort=()=>child.kill('SIGKILL');
            signal?.addEventListener('abort',abort,{once:true});
            child.stdin.on('error',()=>{});
            child.on('error',()=>{failed=true;});
            child.stderr.on('data',b=>{if(diag.length<1024) diag+=b.toString('utf8',0,1024);});
            child.stdout.on('data',chunk=>{
                size+=chunk.length;
                if(size>3000000) abort();
                else chunks.push(chunk);
            });
            child.once('close',code=>{
                signal?.removeEventListener('abort',abort);
                if(signal?.aborted) return reject(new InputError('Lectura cancelada.'));
                if(failed || /GLIBC|shared libraries|Exec format/.test(diag))
                    return reject(new InputError('El sistema no pudo ejecutar Astra. Comprueba Linux x64, glibc y permisos.'));
                const audio=Buffer.concat(chunks);
                if(code!==0 || size>3000000 || !validAudio(audio))
                    return reject(new InputError('Astra no completó el audio. Prueba un párrafo más corto y revisa los recursos.'));
                tested=true;
                const peak=diag.match(/peak_kib=(\d{1,8})/);
                if(peak) console.log('Astra · pico del motor '+(Number(peak[1])/1024).toFixed(1)+' MiB');
                resolve(audio);
            });
            child.stdin.end(text,'utf8');
        });
    } finally { busy=false; }
}
// Las antiguas rutas del lector remoto permanecen cerradas.
function handle(req,res) {res.writeHead(404,{'Cache-Control':'no-store'});res.end();}
module.exports={handle,status,allowed:()=>true,render,validAudio};
