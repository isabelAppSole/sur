const { ChannelType } = require('discord.js');
const { createHash } = require('node:crypto');
const { store, norm, InputError } = require('../assistant/store');

function privateLog(channel, guild) {
    return channel?.type === ChannelType.GuildText && channel.guildId === guild.id &&
        channel.permissionsFor(guild.roles.everyone)?.has('ViewChannel') === false &&
        channel.permissionsFor(guild.members.me)?.has(['ViewChannel','SendMessages']);
}
async function configure(i) {
    const channel = i.options.getChannel('canal');
    if (i.options.getString('accion') === 'desactivar') {
        await store.update(i.guildId, state => { delete state.guard; });
        guardian.clear(i.guildId);
        return 'Alertas de Nexus desactivadas.';
    }
    if (!privateLog(channel, i.guild) || !channel.permissionsFor(i.member)?.has('ViewChannel'))
        throw new InputError('Elige un canal de moderación que puedas ver, oculto para @everyone y con permiso de escritura para el bot.');
    if (!i.client.options.intents.has('MessageContent')) throw new InputError('Falta el intent de contenido de mensajes.');
    await store.update(i.guildId, state => { state.guard = channel.id; });
    return 'Alertas activadas en <#' + channel.id + '>. Nexus avisará sin aplicar sanciones automáticas.';
}

function createGuardian(clock = Date.now) {
    const windows = new Map();
    function clear(id) {
        for (const key of windows.keys()) if (key.startsWith(id + ':')) windows.delete(key);
    }
    function count(key, value, ms, unique = false) {
        const now = clock();
        const items = (windows.get(key) || []).filter(x => x.at > now - ms && (!unique || value !== x.value));
        items.push({ at:now, value });
        windows.delete(key);
        if (windows.size >= 10000) windows.delete(windows.keys().next().value);
        windows.set(key, items.slice(-12));
        return items.length;
    }
    setInterval(() => {
        for (const [key, entries] of windows) if (entries.at(-1).at < clock()-60000) windows.delete(key);
    }, 60000).unref();

    function detect(m) {
        const text = m.content.slice(0,4000).replace(/[\u200b-\u200f\uFEFF]/gu,'');
        const normalized = norm(text.replace(/<@!?\d+>/g, ' '));
        const target = m.mentions.users.first()?.id || m.mentions.repliedUser?.id;
        const gid = m.guildId, uid = m.author.id;
        const reasons = [];
        const links = text.match(/https?:\/\/[^\s<>]+/gi) || [];
        const lure = /nitro gratis|free nitro|reclama (tu |el )?premio|regalo gratis|verifica tu cuenta|claim your gift|steam gift/.test(normalized);
        const suspicious = links.some(link => {
            let u;
            try { u = new URL(link); } catch { return false; }
            const domain = u.hostname.toLowerCase();
            if (/(^|\.)(discord\.com|discord\.gg|discord\.gift|discordapp\.com|steampowered\.com)$/.test(domain) && !u.username) return false;
            return lure || /d[i1l]sc[o0]rd|discrod|discor[dт]-|grabify|iplogger/.test(domain) || !!u.username;
        });
        if (suspicious) reasons.push('posible enlace de estafa');
        if (target && target !== uid && /\b(muerete|suicidate|te voy a matar|ojala te mueras|nadie te quiere|das asco|eres (un |una )?(idiota|basura|inutil)|kill yourself)\b/.test(normalized))
            reasons.push('posible acoso dirigido');
        if (text.length > 4 && count(gid + ':flood:' + uid, uid, 8000) >= 7) reasons.push('ráfaga de mensajes');
        if (normalized.length >= 24 || links.length) {
            const digest = createHash('sha256').update(normalized).digest('hex');
            if (count(gid + ':copy:' + digest, uid, 20000, true) >= 3) reasons.push('texto repetido por varias cuentas');
        }
        if (target && target !== uid && count(gid + ':target:' + target, uid, 12000, true) >= 5)
            reasons.push('menciones coordinadas');
        return reasons;
    }
    async function inspect(m) {
        if (!m.guildId || !m.content || m.author.bot || m.webhookId || m.system) return false;
        const { guard } = await store.get(m.guildId);
        if (!guard || guard === m.channelId) return false;
        const log = m.guild.channels.cache.get(guard);
        if (!privateLog(log, m.guild)) return false;
        const reasons = detect(m);
        if (!reasons.length) return false;
        if (count(m.guildId + ':alert:' + m.channelId + ':' + reasons[0], m.author.id, 20000) === 1) {
            await log.send({ content:'**Nexus · Revisar mensaje**\n' + reasons.join(' · ') +
                '\nAutor <@' + m.author.id + '> · Canal <#' + m.channelId + '>\n<' + m.url +
                '>\n-# Detección por reglas. Comprueba el contexto antes de actuar.', allowedMentions:{parse:[]} }).catch(()=>{});
        }
        return true;
    }
    return { detect, inspect, clear };
}
const guardian = createGuardian();
module.exports = { guardian, createGuardian, configure, privateLog };
