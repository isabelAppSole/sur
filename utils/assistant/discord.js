const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ContainerBuilder, TextDisplayBuilder, SeparatorBuilder } = require('discord.js');
const { engine } = require('./engine');
const { InputError, store } = require('./store');
const { getLanguage } = require('../i18n');
const { enabled } = require('../ai');
const { actions } = require('../nexus/actions');
const { normalizeInstruction } = require('../nexus/language');
const { profiles } = require('../nexus/preferences');
const language = guildId => store.storage === 'PostgreSQL' ? getLanguage(guildId) : 'es';

const allowedMentions = { parse: [], repliedUser: false };
const types = ['image/jpeg', 'image/png', 'image/webp'];
async function readAttachment(file, request = fetch) {
    if (!file) return null;
    const url = new URL(file.url);
    if (url.protocol !== 'https:' || !['cdn.discordapp.com', 'media.discordapp.net'].includes(url.host) ||
        !url.pathname.startsWith('/attachments/') || url.username || url.password) throw new InputError('Adjunta el archivo directamente en Discord.');
    const mime = file.contentType?.split(';')[0]?.toLowerCase();
    const image = types.includes(mime);
    if (!image && !/\.(txt|md|js|ts|py|java|css|html|json|csv|log|sql|go|rs|cpp|c|kt|yml|yaml)$/i.test(file.name))
        throw new InputError('Acepto PNG, JPEG, WebP y archivos de texto o código UTF-8.');
    const limit = image ? 2 * 1024 * 1024 : 24000;
    const limitError = new InputError('Usa imágenes de hasta 2 MiB o texto de hasta 24 KB.');
    if (!Number.isFinite(file.size) || file.size > limit) throw limitError;
    const res = await request(url, { redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new InputError('No pude abrir el adjunto. Vuelve a subirlo.');
    let length = 0;
    const chunks = [];
    for await (const chunk of res.body) {
        length += chunk.length;
        if (length > limit) throw limitError;
        chunks.push(chunk);
    }
    const bytes = Buffer.concat(chunks);
    if (image) {
        const valid = mime === 'image/png' ? bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
            : mime === 'image/jpeg' ? bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
                : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
        if (!valid) throw new InputError('La imagen no coincide con su formato.');
        return { image: 'data:' + mime + ';base64,' + bytes.toString('base64') };
    }
    if (!bytes.length || bytes.includes(0)) throw new InputError('Necesito texto UTF-8 sin datos binarios.');
    try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) }; }
    catch { throw new InputError('Convierte el archivo a UTF-8 e inténtalo de nuevo.'); }
}

function controls(result, ctx) {
    if (!result.tag) return [];
    const row = new ActionRowBuilder();
    const add = (name, action, style = ButtonStyle.Secondary) => row.addComponents(
        new ButtonBuilder().setLabel(name).setStyle(style)
            .setCustomId(['soleia', ctx.user.id, ctx.private ? 'p' : 'g', ctx.mode, result.tag, action].join(':')));
    if (result.kind === 'Groq' && !ctx.hasFile) {
        add('Ampliar', 'expand', ButtonStyle.Primary);
        add('Otro ejemplo', 'example');
        add('Resumir', 'summary');
    }
    if (result.command) add('Ver permisos', 'permissions', ButtonStyle.Primary);
    add('Olvidar chat', 'clear');
    if (!ctx.guildId || result.person) return [row];
    const feedback = new ActionRowBuilder();
    for (const [label, op] of [['Útil','useful'],['Más breve','breve'],['Más detalle','amplia'],['Corregir','correct'],['Escuchar','listen']]) {
        feedback.addComponents(new ButtonBuilder().setLabel(label).setStyle(ButtonStyle.Secondary)
            .setCustomId(['soleia',ctx.user.id,ctx.private ? 'p' : 'g',ctx.mode,result.tag,op].join(':')));
    }
    return [row, feedback];
}

function payload(result, ctx) {
    const label = '\n-# Soledad ❣ · ' + result.kind + ' · [Servidor oficial ↗](<https://discord.gg/XRD7S6gRHu>)';
    const full = result.text;
    const long = full.length + label.length > 2000;
    let content = full;
    if (long) {
        const lines = full.split('\n');
        content = [];
        for (const line of lines) {
            if (line.includes('```') || content.join('\n').length + line.length > 1200) break;
            content.push(line);
        }
        content = (content.join('\n').trim() + '\n\n📎 Adjunté la respuesta completa para que puedas copiarla.').trim();
    }
    // V2 is opt-in until the hosting version and interaction paths are tested.
    if (process.env.IA_COMPONENTS_V2 === 'true' && !long && ContainerBuilder && TextDisplayBuilder && SeparatorBuilder && MessageFlags.IsComponentsV2) {
        const container = new ContainerBuilder().setAccentColor(0x9b79c6)
            .addTextDisplayComponents(new TextDisplayBuilder().setContent('**Soledad ❣**'))
            .addSeparatorComponents(new SeparatorBuilder())
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(content || 'Sin respuesta.'))
            .addTextDisplayComponents(new TextDisplayBuilder().setContent(label.trim()));
        const rows = controls(result, ctx);
        if (rows.length) container.addSeparatorComponents(new SeparatorBuilder()).addActionRowComponents(...rows);
        return { components: [container], allowedMentions, flags: MessageFlags.IsComponentsV2 };
    }
    return {
        content: content + label, allowedMentions, components: controls(result, ctx),
        flags: MessageFlags.SuppressEmbeds,
        ...(long ? { files: [{ attachment: Buffer.from(full, 'utf8'), name: 'Soledad.md' }] } : {}),
    };
}
function failure(err) {
    if (err instanceof InputError) return {content:err.message,allowedMentions};
    const safeCode = /^[A-Z_0-9]{2,30}$/.test(err?.code) ? err.code : 'INTERNO';
    console.warn('Consulta de IA fallida ·',safeCode);
    return {content:'No pude completar la consulta. Comprueba `/nexus estado` y la consola del bot.',allowedMentions};
}

function context(i, mode, hidden) {
    return { guildId: i.guildId, channelId: i.channelId, user: i.user, client: i.client, guild: i.guild,
        channel:i.channel, member:i.member, mode, private: hidden };
}

async function slash(i) {
    const hidden = !!i.options.getBoolean('privado');
    const mode = i.options.getString('modo') || 'auto';
    const file = i.options.getAttachment('archivo');
    await i.deferReply(hidden ? { flags: MessageFlags.Ephemeral } : {});
    try {
        if (file && mode === 'wiki') throw new InputError('Para Wikipedia escribe solo un tema.');
        if (file?.contentType?.startsWith('image/') && (!enabled() || mode === 'local'))
            throw new InputError('Las imágenes necesitan Groq. En modo local puedes adjuntar texto o código.');
        const ctx = context(i, mode, hidden);
        ctx.hasFile = !!file;
        const question = i.options.getString('pregunta', true);
        const proposal = await actions.preview(ctx, question).catch(err => {
            if (err instanceof InputError) throw err;
            console.warn('IA action preview:', err.code || err.name);
            return null;
        });
        if (proposal) return await i.editReply(proposal);
        ctx.lang = await language(i.guildId);
        const result = await engine.ask(ctx, {
            question, reset: i.options.getBoolean('nuevo'),
            attachment: await readAttachment(file),
        });
        return await i.editReply(payload(result, ctx));
    } catch (err) { return i.editReply(failure(err)); }
}

async function button(i) {
    const [, owner, visibility, mode, tag, op] = i.customId.split(':');
    if (op === 'listen') {
        if (visibility === 'p' && owner !== i.user.id) return i.reply({content:'Esta respuesta es privada.',flags:64});
        if (i.message.author?.id !== i.client.user.id) return i.reply({content:'Mensaje no válido.',flags:64});
        await i.deferReply({flags:64});
        try {
            const v2Text = i.message.components?.[0]?.components?.filter(c => c.type === 10)?.[1]?.content;
            let content = v2Text || i.message.content.split('\n-# Soledad ❣ · ')[0];
            const file = i.message.attachments?.find(a=>a.name==='Soledad.md');
            if (file) {
                if (file.size > 24000) throw new InputError('La respuesta es demasiado extensa para una lectura.');
                const url = new URL(file.url);
                if (url.origin !== 'https://cdn.discordapp.com' || !url.pathname.startsWith('/attachments/')) throw new InputError('Archivo no válido.');
                const res = await fetch(url,{redirect:'error',signal:AbortSignal.timeout(10000)});
                if (!res.ok) throw new InputError('No pude recuperar la respuesta completa.');
                const chunks=[]; let bytes=0;
                for await (const chunk of res.body) { bytes+=chunk.length; if(bytes>24000) throw new InputError('Archivo demasiado grande.'); chunks.push(chunk); }
                content=Buffer.concat(chunks).toString('utf8');
            }
            return await i.editReply(await require('../nexus/voice').readAloud(i,content));
        } catch(err) { return i.editReply(failure(err)); }
    }
    if (owner !== i.user.id) return i.reply({ content: 'Solo quien inició la conversación puede usar estos botones.', flags: 64 });
    const ctx = context(i, mode, visibility === 'p');
    const current = engine.current(ctx);
    if (!current || current.tag !== tag) return i.reply({ content: 'Esta respuesta ya no está activa. Usa los botones de la última respuesta.', flags: 64 });
    if (op === 'correct') {
        if (!current.canCorrect) return i.reply({ content:'Activa tu perfil con `/nexus perfil aceptar:true` y usa `/nexus corregir` para guardar una respuesta privada.', flags:64 });
        const prompt = new TextInputBuilder().setCustomId('question').setLabel('Pregunta que quieres recordar')
            .setStyle(TextInputStyle.Short).setMaxLength(180).setRequired(true);
        if (current.question) prompt.setValue(current.question);
        const answer = new TextInputBuilder().setCustomId('answer').setLabel('Respuesta para tu chat privado')
            .setStyle(TextInputStyle.Paragraph).setMaxLength(1000).setRequired(true)
            .setPlaceholder('Sin datos personales, enlaces ni menciones.');
        return i.showModal(new ModalBuilder().setTitle('Guardar corrección privada')
            .setCustomId(['nxfix',owner,visibility,mode,tag].join(':'))
            .addComponents(new ActionRowBuilder().addComponents(prompt),new ActionRowBuilder().addComponents(answer)));
    }
    if (['useful','breve','amplia'].includes(op)) {
        if (current.rated) return i.reply({content:'Ya valoraste esta respuesta.',flags:64});
        current.rated = true;
        await i.deferReply({flags:64});
        try {
            if ((await store.get(ctx.guildId)).paused) throw new InputError('La memoria está pausada.');
            return await i.editReply(await profiles.rate(ctx.guildId, ctx.user.id, op));
        } catch (err) { current.rated = false; return i.editReply(failure(err)); }
    }
    if (op === 'clear') {
        try {
            engine.forget(ctx);
            return i.reply({ content: 'Olvidé el contexto de este chat. Los mensajes publicados siguen en Discord.', flags: 64 });
        } catch (err) { return i.reply({ ...failure(err), flags: 64 }); }
    }
    const prompts = { expand: 'Amplía tu última respuesta con más detalle y sin repetir el inicio.',
        example: 'Dame otro ejemplo concreto de tu última respuesta.', summary: 'Resume tu última respuesta en tres frases.',
        permissions: '¿Qué permisos necesito?' };
    await i.deferReply(ctx.private ? { flags: 64 } : {});
    try {
        ctx.lang = await language(i.guildId);
        if (engine.current(ctx)?.tag !== tag) throw new InputError('Usa la respuesta más reciente.');
        const result = await engine.ask(ctx, { question: prompts[op] });
        return await i.editReply(payload(result, ctx));
    } catch (err) { return i.editReply(failure(err)); }
}

async function correction(i) {
    const [,owner,visibility,mode,tag] = i.customId.split(':');
    await i.deferReply({flags:64});
    try {
        const ctx = context(i,mode,visibility === 'p');
        if (owner !== i.user.id || !ctx.guildId || engine.current(ctx)?.tag !== tag)
            throw new InputError('Esta respuesta ya no está activa. Puedes usar `/nexus corregir`.');
        if ((await store.get(ctx.guildId)).paused) throw new InputError('La memoria está pausada.');
        return await i.editReply(await profiles.correct(ctx.guildId,owner,
            i.fields.getTextInputValue('question'), i.fields.getTextInputValue('answer')));
    } catch (err) { return i.editReply(failure(err)); }
}

function route(message, config, continuation = false, identifying = false) {
    const raw = message.content.trim();
    if (!raw || message.webhookId || message.author.bot || !message.guildId || message.mentions.everyone ||
        message.system || raw.startsWith('/')) return null;
    const bot = new RegExp('<@!?' + message.client.user.id + '>', 'g');
    const direct = bot.test(raw);
    const question = direct ? raw.replace(bot, '').trim() : raw;
    // Mantener la tarjeta de cita y la ayuda al mencionar sin texto.
    if (direct && (!question || /^frase(?:\s|$)/i.test(question))) return null;
    const active = config?.id === message.channelId && !config.paused;

    const replyToBot = message.mentions.repliedUser?.id === message.client.user.id;
    if (!direct && !active && !(continuation && replyToBot && message.reference?.messageId)) return null;
    const memberQuestion = /^(?:(?:oye|hey|hola|sole|soledad)[ ,]+)*(?:¿?(?:qui[eé]n|qn|qien|kien|kn) (?:es|ez)|conoces a|qu[eé] sabes de)\s+<@!?\d{17,20}>/iu.test(question);
    const instruction = normalizeInstruction(question.replace(/^(?:ia|ai|oye)\s+/i,''));
    const memberAction = /^(?:banea|banear|expulsa|expulsar|silencia|silenciar|mutea|mutear|desmutea|desmutear|desbanea|asigna|quita|retira|ponle|consulta|muestra|dale)\s+/iu.test(instruction);
    if (!direct && !replyToBot && !memberQuestion && !memberAction && !(identifying && /^(?:(?:.{1,40} )?es )?<@!?\d{17,20}>/i.test(question)) && message.mentions.users.size && !/^(?:dame|abraza|abrazo|hug|avatar|muestra|dale)/i.test(question)) return null;
    if (!direct && message.reference?.messageId && !replyToBot) return null;
    const text = question.replace(/^(?:ia|ai)\s+/i, '').trim();
    if (!text || (!direct && /^[!.$#?]/.test(text))) return null;
    const explicitAI = /^(?:ia|ai)\s+/i.test(question);
    return { question: text, mode: config?.id === message.channelId ? config.mode : (explicitAI ? 'auto' : 'local') };
}

async function handleMessage(message) {
    const cfg = await store.get(message.guildId).catch(() => null);
    if (!cfg) return false;
    // Las respuestas fuera del canal configurado siguen siendo locales.
    const last = engine.current({guildId: message.guildId, channelId: message.channelId, user:message.author, mode:'local'});
    const activeSession = cfg.channel?.mode === 'auto'
        ? engine.current({guildId:message.guildId,channelId:message.channelId,user:message.author,mode:'auto'}) : last;
    const identifying = ['identify','choice'].includes(activeSession?.person?.stage) && activeSession.person.until > Date.now();
    const request = route(message, cfg.channel, !!last?.replyId && last.replyId === message.reference?.messageId, identifying);
    if (!request) return false;
    const ctx = { client: message.client, guild: message.guild, guildId: message.guildId, channelId: message.channelId,
        member:message.member, channel:message.channel,
        user: message.author, mentions: message.mentions.users, mode: request.mode, private: false };
    try {
        const proposal = await actions.preview(ctx, request.question);
        if (proposal) { await message.reply(proposal); return true; }
        await message.channel.sendTyping().catch(() => {});
        ctx.lang = await language(message.guildId);
        const result = await engine.ask(ctx, request);
        const sent = await message.reply(payload(result, ctx));
        const session = engine.current(ctx);
        if (session && session.tag === result.tag) session.replyId = sent.id;
    } catch (err) {
        if (!(err instanceof InputError && /^Espera \d+ s/.test(err.message))) await message.reply(failure(err)).catch(() => {});
    }
    return true;
}
module.exports = { slash, button, correction, handleMessage, route, payload, readAttachment, allowedMentions };
