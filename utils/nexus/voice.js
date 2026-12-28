const astra = require('./astra');
const { Readable } = require('node:stream');
const { existsSync } = require('node:fs');
const { spawn } = require('node:child_process');
const { ChannelType, PermissionFlagsBits } = require('discord.js');
const { InputError, store, sensitive } = require('../assistant/store');
const { settings } = require('./preferences');
const { engine } = require('../assistant/engine');
const ai = require('../ai');

const active = new Map(), cooldown = new Map(), notes = new Map(), usage = new Map();
function speakable(text) {
    return text.replace(/```[\s\S]*?(?:```|$)/g, ' bloque de código. ').replace(/https?:\/\/\S+|<[^>]+>/g,' ')
        .replace(/[*_~#`|\[\]\u0000]/g,' ').replace(/\s+/g,' ').trim();
}
async function synthesize(text,user,signal) {
    const phrase = speakable(text);
    if (!phrase) throw new InputError('Elige un mensaje que tenga texto para leer.');
    return astra.render(phrase.slice(0,700),signal);
}

function wav(pcm, sampleRate = 48000, channels = 2) {
    const h = Buffer.alloc(44);
    h.write('RIFF'); h.writeUInt32LE(pcm.length + 36,4); h.write('WAVEfmt ',8);
    h.writeUInt32LE(16,16); h.writeUInt16LE(1,20); h.writeUInt16LE(channels,22);
    h.writeUInt32LE(sampleRate,24); h.writeUInt32LE(sampleRate*2*channels,28);
    h.writeUInt16LE(channels*2,32); h.writeUInt16LE(16,34); h.write('data',36);
    h.writeUInt32LE(pcm.length,40);
    return Buffer.concat([h,pcm]);
}

// El sintetizador entrega PCM mono de 16 bits. Discord usa estéreo a 48 kHz.
function stereo(buffer) {
    const rate = buffer.readUInt32LE(24), offset = buffer.indexOf('data', 36) + 8;
    if (offset < 44 || !rate || buffer.readUInt16LE(22) !== 1 || buffer.readUInt16LE(34) !== 16) throw new InputError('Audio incompatible.');
    const samples = Math.floor((buffer.length-offset)/2), frames = Math.floor(samples*48000/rate);
    const out = Buffer.alloc(Math.ceil(frames/960)*3840);
    for (let f = 0; f < frames; f++) {
        const pos = f*rate/48000, i = Math.floor(pos);
        const a = buffer.readInt16LE(offset+2*i), b = buffer.readInt16LE(offset+2*Math.min(i+1,samples-1));
        const sample = Math.round(a+(b-a)*(pos-i));
        out.writeInt16LE(sample,f*4);
        out.writeInt16LE(sample,f*4+2);
    }
    return out;
}

async function check(i, external) {
    const config = settings(await store.get(i.guildId));
    if (!config.voice) throw new InputError('La voz está desactivada en este servidor.');
    if (external && (!ai.enabled() || !config.cloud)) throw new InputError('Para transcribir voz se necesita Groq habilitado. La lectura local sigue disponible.');
    if ((cooldown.get(i.user.id)||0) > Date.now()) throw new InputError('Espera unos segundos antes de pedir otro audio.');
    if (external) {
        if (!usage.has(i.guildId)) {
            usage.set(i.guildId,0);
            setTimeout(()=>usage.delete(i.guildId),60000).unref();
        }
        if (usage.get(i.guildId) >= 12) throw new InputError('Límite de transcripciones del servidor. Espera un minuto.');
        usage.set(i.guildId,usage.get(i.guildId)+1);
    }
    cooldown.set(i.user.id,Date.now()+6000);
    setTimeout(()=>cooldown.delete(i.user.id),6000).unref();
}
let reading = false;
async function readAloud(i, text) {
    await check(i,false);
    if (sensitive(text)) throw new InputError('Oculta los datos sensibles antes de pedir la lectura.');
    const phrase = speakable(text);
    if (!phrase || phrase.length > 4200) throw new InputError('La lectura admite hasta 4200 caracteres de texto. Divide las respuestas más largas.');
    if (reading) throw new InputError('Ya hay una lectura en proceso.');
    reading = true;
    try {
        const parts = [];
        let remaining = phrase, bytes = 0;
        while (remaining) {
            let end = Math.min(600,remaining.length);
            if (end < remaining.length) {
                const boundary = remaining.lastIndexOf(' ',end);
                if (boundary > 0) end = boundary;
            }
            const part = remaining.slice(0,end).trim();
            remaining = remaining.slice(end).trim();
            const audio = await astra.render(part);
            if (!astra.validAudio(audio)) throw new InputError('Audio incompatible.');
            bytes += audio.length-44;
            if (bytes > 7*1024*1024) throw new InputError('El audio supera el límite de tamaño. Divide la lectura.');
            parts.push(audio.subarray(44));
        }
        return {content:'Soledad · lectura completa · voz sintética de Astra Mini',files:[{attachment:wav(Buffer.concat(parts),24000,1),name:'Soledad.wav'}]};
    } finally { reading = false; }
}

// Discord no siempre proporciona la duración. Extraer solo el audio antes de enviarlo.
function normalizeAudio(bytes, signal) {
    const binary = require('ffmpeg-static');
    const limit = 90 * 16000 * 2;
    return new Promise((resolve,reject)=>{
        const proc = spawn(binary && existsSync(binary) ? binary : 'ffmpeg', [
            '-nostdin','-v','error','-protocol_whitelist','pipe','-format_whitelist','wav,ogg,mp3,mov,matroska,webm,flac,aac',
            '-threads','1','-i','pipe:0','-map','0:a:0','-vn','-ac','1','-ar','16000',
            '-t','91','-f','s16le','pipe:1',
        ],{stdio:['pipe','pipe','ignore'], timeout:10000, signal, killSignal:'SIGKILL', env:{PATH:process.env.PATH}});
        const chunks = [];
        let size = 0;
        proc.stdin.on('error',()=>{});
        proc.stdout.on('data',part=>{
            size += part.length;
            if (size > limit) proc.kill('SIGKILL');
            else chunks.push(part);
        });
        proc.once('error',()=>reject(new InputError('No pude convertir la nota. Comprueba FFmpeg o vuelve a intentarlo.')));
        proc.once('close',status=>{
            if (size > limit) return reject(new InputError('La nota supera los 90 segundos.'));
            if (status !== 0 || !size) return reject(new InputError('No pude leer ese audio. Prueba con una nota OGG o WAV.'));
            resolve({bytes:wav(Buffer.concat(chunks),16000,1),name:'consulta.wav'});
        });
        proc.stdin.end(bytes);
    });
}
async function audioFile(file, request = fetch, signal) {
    const limit = 6 * 1024 * 1024;
    const url = new URL(file.url);
    const ext = file.name.toLowerCase().match(/\.(wav|ogg|mp3|m4a|webm|flac|mp4)$/)?.[1];
    if (!ext || url.origin !== 'https://cdn.discordapp.com' || !url.pathname.startsWith('/attachments/') ||
        url.username || url.password || !Number.isFinite(file.size) || file.size > limit || file.duration > 90)
        throw new InputError('Adjunta una nota de voz de hasta 6 MiB y 90 segundos.');
    const timeout = AbortSignal.timeout(10000);
    const res = await request(url, {redirect:'error',signal:signal ? AbortSignal.any([timeout,signal]) : timeout});
    if (!res.ok) throw new InputError('No se pudo descargar el audio.');
    const chunks = [];
    let bytes = 0;
    for await (const chunk of res.body) {
        bytes += chunk.length;
        if (bytes > limit) throw new InputError('Audio demasiado grande.');
        chunks.push(chunk);
    }
    return normalizeAudio(Buffer.concat(chunks),signal);
}
async function transcribe(input, api = ai.openai, signal) {
    const { toFile } = require('openai');
    const data = await api.audio.transcriptions.create({ file:await toFile(input.bytes,input.name),
        model:process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo', language:'es', response_format:'verbose_json' },{signal});
    if (data.duration > 90) throw new InputError('Usa una nota de voz más corta.');
    const question = data.text?.trim();
    if (!question || sensitive(question)) throw new InputError('No entendí el audio o contiene datos sensibles.');
    return question;
}
async function answer(i, question, liveChannel, signal) {
    const result = await engine.ask({ guild:i.guild,guildId:i.guildId,client:i.client,user:i.user,lang:'es',
        voice:true,mode:'auto',channelId:liveChannel?.id || i.channelId,private:!liveChannel },{question});
    return { text:result.text, sound:await synthesize(result.text,i.user.id,signal) };
}
async function note(i) {
    await check(i,true);
    const key = i.guildId + ':' + i.user.id;
    if (notes.has(key) || notes.size >= 4) throw new InputError('Hay otras notas en proceso. Espera unos segundos.');
    const controller = new AbortController(), {signal} = controller;
    notes.set(key,controller);
    try {
        const input = await audioFile(i.options.getAttachment('audio',true),fetch,signal);
        signal.throwIfAborted();
        const question = await transcribe(input,ai.openai,signal);
        signal.throwIfAborted();
        const reply = await answer(i,question,null,signal);
        signal.throwIfAborted();
        return {content:'**Entendí** · ' + question.slice(0,400) + '\n\n' + reply.text.slice(0,1400),
            allowedMentions:{parse:[]},files:[{attachment:reply.sound,name:'Soledad.wav'}]};
    } catch (error) {
        if (signal.aborted) throw new InputError('Nota cancelada.');
        throw error;
    } finally { notes.delete(key); }
}

function capture(connection, userId, signal, voice) {
    const Opus = require('opusscript');
    const codec = new Opus(48000,2,Opus.Application.VOIP);
    const rx = connection.receiver.subscribe(userId,{end:{behavior:voice.EndBehaviorType.AfterSilence,duration:1350}});
    return new Promise((resolve,reject) => {
        const parts = [];
        let size = 0, done = false;
        const timer = setTimeout(()=>finish(),20000);
        function cancel() { finish(true); }
        function finish(aborted = false) {
            if (done) return;
            done = true; clearTimeout(timer); signal.removeEventListener('abort',cancel);
            rx.destroy(); codec.delete();
            if (aborted || size < 32000) reject(new InputError('Turno cancelado o sin voz suficiente.'));
            else resolve({ bytes:wav(Buffer.concat(parts)), name:'turno.wav' });
        }
        signal.addEventListener('abort',cancel,{once:true});
        rx.on('data', packet => {
            if (done) return;
            try {
                const part = Buffer.from(codec.decode(packet));
                parts.push(part); size += part.length;
                if (size >= 3840000) finish();
            } catch { cancel(); }
        });
        rx.once('end',()=>finish());
        rx.once('error',cancel);
        if (signal.aborted) cancel();
    });
}

async function live(i) {
    const voice = require('@discordjs/voice');
    const channel = i.member.voice?.channel;
    if (channel?.type !== ChannelType.GuildVoice || !channel.permissionsFor(i.guild.members.me)?.has(['ViewChannel','Connect','Speak']) ||
        !channel.permissionsFor(i.member)?.has(['ViewChannel','Connect','Speak']) || i.member.voice.serverMute)
        throw new InputError('Entra en un canal de voz donde ambos podamos hablar.');
    await check(i,true);
    const key = i.guildId;
    if (active.has(key) || voice.getVoiceConnection(key)) throw new InputError('Ya hay un turno de voz en curso.');
    const controller = new AbortController();
    const { signal } = controller;
    const session = { controller, user:i.user.id, channel:channel.id };
    active.set(key,session);
    const watchdog = setTimeout(()=>controller.abort(),230000);
    let connection, player;
    const release = () => {
        player?.stop(true);
        if (connection && connection.state.status !== voice.VoiceConnectionStatus.Destroyed) connection.destroy();
    };
    signal.addEventListener('abort',release,{once:true});
    const verify = () => {
        if (signal.aborted || i.member.voice.channelId !== channel.id || i.member.voice.serverMute ||
            i.guild.members.me.voice.channelId !== channel.id) throw new InputError('El turno de voz terminó.');
    };
    try {
        connection = voice.joinVoiceChannel({guildId:key,channelId:channel.id,adapterCreator:i.guild.voiceAdapterCreator,
            selfDeaf:false,selfMute:false,daveEncryption:true});
        connection.on('error',()=>controller.abort());
        await voice.entersState(connection,voice.VoiceConnectionStatus.Ready,12000);
        verify();
        await i.editReply('Habla ahora. Escucharé únicamente tu cuenta durante un máximo de 20 segundos. Usa `/nexus detener` para terminar.');
        const input = await capture(connection,i.user.id,signal,voice);
        verify();
        await i.editReply('Estoy procesando tu turno. Dejé de escuchar.');
        const question = await transcribe(input,ai.openai,signal);
        verify();
        const reply = await answer(i,question,channel,signal);
        verify();
        if (!settings(await store.get(key)).voice) throw new InputError('Se desactivó la voz.');
        verify();
        player = voice.createAudioPlayer();
        player.on('error',()=>controller.abort());
        connection.subscribe(player);
        player.play(voice.createAudioResource(Readable.from([stereo(reply.sound)]),{inputType:voice.StreamType.Raw}));
        await voice.entersState(player,voice.AudioPlayerStatus.Playing,6000);
        await voice.entersState(player,voice.AudioPlayerStatus.Idle,68000);
        if (signal.aborted) throw new InputError('Se detuvo el turno.');
        return {content:reply.text.slice(0,1900),allowedMentions:{parse:[]}};
    } catch (error) {
        if (signal.aborted) throw new InputError('Se detuvo el turno.');
        throw error;
    } finally {
        clearTimeout(watchdog);
        release(); active.delete(key);
    }
}
function stop(i) {
    const note = notes.get(i.guildId + ':' + i.user.id);
    note?.abort();
    const session = active.get(i.guildId);
    if (note && session?.user !== i.user.id) return 'Nota detenida.';
    if (!session) return 'No hay un turno activo.';
    if (session.user !== i.user.id && !i.memberPermissions?.has(PermissionFlagsBits.ManageGuild))
        throw new InputError('Solo el participante o un administrador puede detenerlo.');
    session.controller.abort();
    return 'Turno detenido.';
}
function shutdown(guildId,userId) {
    const session = active.get(guildId);
    if (!userId || session?.user === userId) session?.controller.abort();
    for (const [key,controller] of notes) {
        if (userId ? key === guildId + ':' + userId : key.startsWith(guildId + ':')) controller.abort();
    }
}
function voiceChanged(state) {
    const session = active.get(state.guild.id);
    if (!session || ![session.user,state.client.user.id].includes(state.id)) return;
    if (state.channelId !== session.channel || state.serverMute) session.controller.abort();
}
module.exports = { live, note, readAloud, stop, shutdown, voiceChanged, audioFile, synthesize, stereo, wav, transcribe, capture };
