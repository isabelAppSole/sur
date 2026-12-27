const { PermissionFlagsBits } = require('discord.js');
function answer(ctx, question, session) {
    const q = question.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[¿?¡!.,]/g,'').replace(/\s+/g,' ').trim();
    const guild = ctx.guild || ctx.client?.guilds?.cache?.get(ctx.guildId);
    if (!guild || !ctx.guildId || guild.id !== ctx.guildId) return null;
    const count = /\b(cuant[oa]s?|numero|cantidad|total)\b/.test(q);
    const server = /\b(servidor|server|aqui|guild|somos)\b/.test(q);
    const members = /\b(personas|miembros|usuarios|gente|integrantes|participantes)\b/.test(q);
    const follow = session.serverTopic === 'members' && /^(?:y )?(?:cuantos? )?(?:bots|humanos|personas reales)(?: hay)?$/.test(q);
    const bots = /\bbots\b/.test(q), humans = /\b(humanos|personas reales|sin bots)\b/.test(q);
    const result = text => ({text,kind:'datos del servidor'});
    if ((count && (members || bots || humans || /\bsomos\b/.test(q)) && (server || /\bhay\b/.test(q))) || follow) {
        session.serverTopic = 'members';
        const total = guild.memberCount;
        if (!Number.isInteger(total)) return result('Discord no me proporciona el total de miembros ahora.');
        if (humans || bots) {
            const cache = guild.members.cache;
            if (cache.size !== total) return result('Hay '+total+' miembros en total, pero no tengo la lista completa para separar humanos y bots con exactitud.');
            const botCount = cache.filter(m=>m.user.bot).size;
            return result(humans ? 'Hay '+(total-botCount)+' miembros humanos.' : 'Hay '+botCount+' bots.');
        }
        return result('En este servidor hay **'+total+' miembros** en total, incluidos los bots.');
    }
    if (count && /\bcanales\b/.test(q)) {
        const visible = guild.channels.cache.filter(c=>c.permissionsFor?.(ctx.member)?.has(PermissionFlagsBits.ViewChannel) && c.permissionsFor?.(guild.members.me)?.has(PermissionFlagsBits.ViewChannel));
        return result('Puedo identificar **'+visible.size+' canales** visibles para ambos en mi caché actual.');
    }
    if (count && /\broles\b/.test(q)) return result('Hay **'+guild.roles.cache.filter(r=>r.id!==guild.id).size+' roles** registrados en mi caché, sin contar @everyone.');
    if (/^(?:como se llama|cual es el nombre de) (?:este |el )?(?:servidor|server)$/.test(q)) return result('Este servidor se llama '+guild.name+'.');
    if (/^(?:cuando se creo|cuando fue creado|que antiguedad tiene) (?:este |el )?(?:servidor|server)$/.test(q)) return result('El servidor fue creado el <t:'+Math.floor(guild.createdTimestamp/1000)+':D>.');
    return null;
}
module.exports = {answer};
