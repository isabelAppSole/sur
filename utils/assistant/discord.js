const { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { engine } = require('./engine');
const { InputError, store } = require('./store');
const { getLanguage } = require('../i18n');
const { enabled } = require('../ai');
const language = guildId => process.env.DATABASE_URL ? getLanguage(guildId) : 'es';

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
    return [row];
}

function payload(result, ctx) {
    const label = '\n-# Soledad ❣ · ' + result.kind;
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
    return {
        content: content + label, allowedMentions, components: controls(result, ctx),
        ...(long ? { files: [{ attachment: Buffer.from(full, 'utf8'), name: 'Soledad.md' }] } : {}),
    };
}
const failure = err => ({ content: err instanceof InputError ? err.message : 'No pude completar la consulta. Inténtalo de nuevo en unos segundos.', allowedMentions });

function context(i, mode, hidden) {
    return { guildId: i.guildId, channelId: i.channelId, user: i.user, client: i.client, guild: i.guild, mode, private: hidden };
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
        ctx.lang = await language(i.guildId);
        const result = await engine.ask(ctx, {
            question: i.options.getString('pregunta', true), reset: i.options.getBoolean('nuevo'),
            attachment: await readAttachment(file),
        });
        return await i.editReply(payload(result, ctx));
    } catch (err) { return i.editReply(failure(err)); }
}

async function button(i) {
    const [, owner, visibility, mode, tag, op] = i.customId.split(':');
    if (owner !== i.user.id) return i.reply({ content: 'Solo quien inició la conversación puede usar estos botones.', flags: 64 });
    const ctx = context(i, mode, visibility === 'p');
    const current = engine.current(ctx);
    if (!current || current.tag !== tag) return i.reply({ content: 'Esta respuesta ya no está activa. Usa los botones de la última respuesta.', flags: 64 });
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

function route(message, config) {
    const raw = message.content.trim();
    if (!raw || message.webhookId || message.author.bot || !message.guildId || message.mentions.everyone ||
        message.system || raw.startsWith('/')) return null;
    const bot = new RegExp('<@!?' + message.client.user.id + '>', 'g');
    const direct = bot.test(raw);
    const question = direct ? raw.replace(bot, '').trim() : raw;
    // Mantener la tarjeta de cita y la ayuda al mencionar sin texto.
    if (direct && (!question || /^frase(?:\s|$)/i.test(question))) return null;
    const active = config?.id === message.channelId && !config.paused;
    if (!direct && !active) return null;
    const replyToBot = message.mentions.repliedUser?.id === message.client.user.id;
    if (!direct && !replyToBot && message.mentions.users.size && !/^(?:dame|abraza|abrazo|hug|avatar|muestra|dale)/i.test(question)) return null;
    if (!direct && message.reference?.messageId && !replyToBot) return null;
    const text = question.replace(/^(?:ia|ai)\s+/i, '').trim();
    if (!text || (!direct && /^[!.$#?]/.test(text))) return null;
    const explicitAI = /^(?:ia|ai)\s+/i.test(question);
    return { question: text, mode: config?.id === message.channelId ? config.mode : (explicitAI ? 'auto' : 'local') };
}

async function handleMessage(message) {
    const cfg = await store.get(message.guildId).catch(() => null);
    if (!cfg) return false;
    const request = route(message, cfg.channel);
    if (!request) return false;
    const ctx = { client: message.client, guild: message.guild, guildId: message.guildId, channelId: message.channelId,
        user: message.author, mentions: message.mentions.users, mode: request.mode, private: false };
    try {
        await message.channel.sendTyping().catch(() => {});
        ctx.lang = await language(message.guildId);
        const result = await engine.ask(ctx, request);
        await message.reply(payload(result, ctx));
    } catch (err) {
        if (!(err instanceof InputError && /^Espera \d+ s/.test(err.message))) await message.reply(failure(err)).catch(() => {});
    }
    return true;
}
module.exports = { slash, button, handleMessage, route, payload, readAttachment, allowedMentions };
