const { PermissionFlagsBits } = require('discord.js');
const aliases = {
    cuantos:['cuantos','cuantoss','cuantoz','kuantos','cuantso','cuatos','cuants','cntos'],
    cuantas:['cuantas','kuantas','cuatnas','cntas','cuatas'],
    personas:['personas','perzonas','persnas','personaz','perosnas','personass','pers'],
    miembros:['miembros','mienbros','miembors','miembos','miembross'],
    usuarios:['usuarios','usarios','usuairos','usu'],
    servidor:['servidor','serbidor','servidro','servdor','server','sv','servidol','serber'],
    canales:['canales','canles','canlaes','kanales'],
    roles:['roles','rolles','roels','rroles'],
    bots:['bots','botz','botss'],
    humanos:['humanos','umanos','humnaos'],
    hay:['hay','ay','hai','ahy'],
    aqui:['aqui','aki','ak','aaca','aca'],
    como:['como','kmo','komo','cm'],
    llama:['llama','yama','llma'],
    cuando:['cuando','kuando','cundo'],
    creo:['creo','creoo','kreo'],
    gente:['gente','jente','gent']
};
const dictionary = new Map();
for (const [canonical, variants] of Object.entries(aliases)) {
    for (const variant of variants) dictionary.set(variant, canonical);
}
function normalizeQuestion(question) {
    return String(question).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
        .replace(/[¿?¡!.,;:]/g,' ').replace(/\s+/g,' ').trim()
        .split(' ').map(word => dictionary.get(word) || dictionary.get(word.replace(/(.)\1{2,}/g,'$1')) || word)
        .join(' ').replace(/\b(?:q|ke)\b/g,'que')
        .replace(/\b(?:plis|pls|xfa|porfa|por favor)\b/g,'')
        .replace(/\s+/g,' ').trim();
}
function answer(ctx, question, session) {
    const q = normalizeQuestion(question);
    if (/^(?:no |ejecuta |usa |aplica |banea |expulsa |silencia )/.test(q)) return null;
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
module.exports = {answer,normalizeQuestion};
