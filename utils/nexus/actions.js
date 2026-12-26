const { randomUUID } = require('node:crypto');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, escapeMarkdown } = require('discord.js');
const { store, sensitive, InputError } = require('../assistant/store');
const { settings } = require('./preferences');

const perms = { slow: 'ManageChannels', topic: 'ManageChannels', poll:'SendPolls', pin:'PinMessages' };
const allowedMentions = { parse: [], repliedUser: false };

// Solo una instrucción explícita del autor. No se ejecutan salidas del modelo, adjuntos o audio.
function parse(text) {
    const raw = text.trim().replace(/^(?:por favor[ ,]+|puedes |podrías )/iu, '');
    if (raw.length > 680 || /[\n\r]/.test(raw)) return null;
    let match = raw.match(/^(?:activa|pon|establece|cambia) (?:el )?modo lento (?:a |de )?(\d{1,5})(?: ?(?:s|segundos?))?\.?$/i);
    if (match || /^desactiva (?:el )?modo lento$/i.test(raw)) {
        const seconds = Number(match?.[1] || 0);
        if (seconds > 21600) throw new InputError('Elige entre 0 y 21600 segundos.');
        return { type:'slow', seconds, label:'Cambiar el modo lento a ' + seconds + ' segundos' };
    }
    match = raw.match(/^(?:fija|ancla) (?:el )?mensaje (\d{17,20})$/i);
    if (match) return { type:'pin', id:match[1], label:'Fijar el mensaje ' + match[1] };
    match = raw.match(/^(?:cambia|pon|establece) (?:el )?tema del canal (?:a |por |en )?(.+)$/i);
    if (match) return { type:'topic', text:match[1], label:'Nuevo tema · ' + match[1] };
    match = raw.match(/^(?:crea|haz|publica) (?:una )?encuesta[ :]+(.+)$/i);
    if (match) {
        const [question, ...options] = match[1].split('|').map(s => s.trim());
        if (!question || question.length > 250 || options.length < 2 || options.length > 5 ||
            options.some(s => !s || s.length > 55) || new Set(options).size !== options.length)
            throw new InputError('Prueba «crea una encuesta ¿Cuándo jugamos? | Hoy | Mañana». Usa de 2 a 5 opciones distintas.');
        return { type:'poll', question, options, label:'Encuesta pública de 24 h · ' + question + ' · ' + options.join(' / ') };
    }
    return null;
}

function authorize(channel, member, me, plan) {
    if (channel?.type !== ChannelType.GuildText || !member || !me) throw new InputError('Usa un canal de texto del servidor.');
    const check = ['ViewChannel', 'SendMessages', perms[plan.type]];
    if (plan.type === 'pin') check.push('ReadMessageHistory');
    if (!channel.permissionsFor(member)?.has(check) || !channel.permissionsFor(me)?.has(check))
        throw new InputError('Ambos necesitamos el permiso ' + perms[plan.type] + ' en este canal.');
}

function createActions(memory = store, now = Date.now) {
    const pending = new Map(), limits = new Map();
    async function preview(ctx, question) {
        if (!ctx.guildId || ctx.voice || ctx.hasFile || !['auto','local'].includes(ctx.mode)) return null;
        const plan = parse(question);
        if (!plan) return null;
        const owner = ctx.user.id;
        let rate = limits.get(owner);
        if (!rate || rate.until <= now()) {
            rate = {count:0,until:now()+60000};
            limits.set(owner,rate);
            setTimeout(()=>{ if (limits.get(owner) === rate) limits.delete(owner); },60000).unref();
        }
        if (++rate.count > 6) throw new InputError('Espera ' + Math.ceil((rate.until-now())/1000) + ' s para proponer otra acción.');
        if (plan.type !== 'pin' && (sensitive(plan.label) || /@|<[\u0023&]/.test(plan.label)))
            throw new InputError('No publiques datos personales ni menciones en una acción.');
        if (!settings(await memory.get(ctx.guildId)).actions) throw new InputError('Las acciones están desactivadas en este servidor.');
        authorize(ctx.channel, ctx.member, ctx.guild.members.me, plan);
        const key = randomUUID();
        for (const [id, p] of pending) if (p.until <= now() || (p.owner === owner && p.guild === ctx.guildId)) pending.delete(id);
        if (pending.size >= 1000) throw new InputError('Hay demasiadas solicitudes. Inténtalo en un minuto.');
        pending.set(key, { owner, plan, channel:ctx.channelId, guild:ctx.guildId, until:now()+60000 });
        setTimeout(() => pending.delete(key), 60000).unref();
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setLabel('Confirmar').setStyle(ButtonStyle.Primary).setCustomId('nxrun:yes:' + key),
            new ButtonBuilder().setLabel('Cancelar').setStyle(ButtonStyle.Secondary).setCustomId('nxrun:no:' + key));
        return { allowedMentions, content:'**Acción en <#' + ctx.channelId + '>**\n' + escapeMarkdown(plan.label) +
            '\n-# El cambio será visible en el canal. Solo tú puedes confirmarlo durante 60 segundos.', components:[row] };
    }
    async function run(i) {
        const [,op,id] = i.customId.split(':');
        const p = pending.get(id);
        if (!p || now() >= p.until || p.guild !== i.guildId || p.channel !== i.channelId || p.owner !== i.user.id)
            return i.reply({content:'Esta acción caducó, ya se usó o pertenece a otra persona.', flags:64});
        pending.delete(id);
        await i.deferUpdate();
        const finish = content => i.editReply({ content, components:[], allowedMentions });
        if (op !== 'yes') return finish('Acción cancelada.');
        try {
            const [member, me, channel, state] = await Promise.all([
                i.guild.members.fetch({user:p.owner,force:true}), i.guild.members.fetchMe({force:true}),
                i.guild.channels.fetch(p.channel, {force:true}), memory.get(p.guild),
            ]);
            if (!settings(state).actions) throw new InputError('Las acciones están desactivadas.');
            const plan = p.plan;
            authorize(channel, member, me, plan);
            const reason = 'Nexus · Confirmado por ' + p.owner;
            switch (plan.type) {
                case 'slow': await channel.setRateLimitPerUser(plan.seconds, reason); break;
                case 'topic': await channel.setTopic(plan.text, reason); break;
                case 'pin': await (await channel.messages.fetch(plan.id)).pin(reason); break;
                case 'poll':
                    await channel.send({ poll:{ question:{text:plan.question}, answers:plan.options.map(text=>({text})),
                        duration:24, allowMultiselect:false }, allowedMentions });
                    break;
                default: throw new InputError('Acción no reconocida.');
            }
            return finish('✓ Acción completada · ' + escapeMarkdown(plan.label));
        } catch (err) { return finish(err instanceof InputError ? err.message : 'No pude confirmar el cambio. Comprueba el canal y sus permisos.'); }
    }
    return { preview, run };
}
module.exports = { parse, authorize, createActions, actions:createActions() };
