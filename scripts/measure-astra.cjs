// Prueba sin Discord y sin credenciales. Invocar desde la raíz con node scripts/measure-astra.cjs
const fs=require('node:fs');
const d=require('discord.js');
const real=console.log;
const voice=require('../utils/nexus/voice');
const astra=require('../utils/nexus/astra');
const say=async text=>{
    const start=Date.now();
    const p=voice.synthesize(text,'100000000000000001');
    const audio=await p;
    if(!astra.validAudio(audio)) throw Error('WAV incompatible');
    console.log('Síntesis',text.length,(Date.now()-start)/1000,(audio.length-44)/48000,'PCM',voice.stereo(audio).length);
};
d.REST.prototype.get=async()=>({flags:0});
d.Client.prototype.login=async function(){
    console.log=real;
    real('Comandos:',this.commands.size,'Node inicial:',process.memoryUsage().rss);
    try {
        for(const text of JSON.parse(fs.readFileSync(0,'utf8'))) await say(text);
        real('Node máximo KiB',process.resourceUsage().maxRSS);
        process.exit(0);
    } catch(err){console.error(err.message);process.exit(1);}
};
console.log=()=>{};
process.env.DATABASE_URL='';
process.env.DOTENV_CONFIG_QUIET='true';
require('../index');
