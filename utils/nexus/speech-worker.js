const { parentPort, workerData } = require('node:worker_threads');
(async () => {
    const { default: speak } = await import('espeak-ng');
    const module = await speak({ arguments:['-w','voice.wav','-v','es-la+f3','-s','158','--',workerData],
        print:()=>{}, printErr:()=>{} });
    parentPort.postMessage(module.FS.readFile('voice.wav'));
})().catch(() => parentPort.postMessage(null));
