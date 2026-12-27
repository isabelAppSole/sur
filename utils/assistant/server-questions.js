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
    gente:['gente','jente','gent'],
    usuarios:['usuarios','usarios','usuairos','usu','users','user'],
    rol:['rol','roll','role'],
    baneado:['baneado','vaneado','baniado','banneado','baneo'],
    discord:['discord','discor','diskord','dsc'],
    nombre:['nombre','nonbre','nomvre'],
    igual:['igual','iguales','igul'],
    entro:['entro','entró','enttro'],
    veces:['veces','veses','vezes'],
    cuanto:['cuanto','kuanto','cuato','cnto']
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
    let userId = question.match(/<@!?(\d{17,20})>/)?.[1];
    const roleId = question.match(/<@&(\d{17,20})>/)?.[1];
    const contextual = /^(?:y |tambien )?(?:que roles tiene|cuando entro|hace cuanto esta en discord|desde cuando esta aqui|cuantos roles tiene)(?: el| ella)?$/.test(q);
    if (!userId && contextual && session.serverUserId && guild.members.cache.has(session.serverUserId)) userId = session.serverUserId;
    const personalQuery = /\b(discord|cuenta|entro|ingreso|unio|llego|roles tiene|se llaman|mismo nombre|baneado|hace cuanto|desde cuando)\b/.test(q);
    if (!userId && personalQuery) {
        const clean = value => String(value || '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
        const original = clean(question).replace(/[¿?¡!]/g,' ');
        const names = [];
        for (const member of guild.members.cache.values()) {
            const variants = [member.user.username, member.displayName, member.user.globalName].map(clean).filter(n=>n.length>=2);
            const hits = variants.filter(n=> {
                const index = original.indexOf(n);
                return index >= 0 && !/[\p{L}\p{N}_]/u.test(original[index-1] || '') && !/[\p{L}\p{N}_]/u.test(original[index+n.length] || '');
            });
            if (hits.length) names.push({id:member.id,length:Math.max(...hits.map(n=>n.length))});
        }
        const self = /\b(mi cuenta|cuando entre|cuando ingrese|llevo|tengo|me uni|me llamo)\b/.test(q);
        if (!self && names.length) {
            const longest = Math.max(...names.map(n=>n.length));
            const matches = names.filter(n=>n.length===longest);
            if (matches.length !== 1 || guild.members.cache.size !== guild.memberCount)
                return {kind:'datos del servidor',text:'No puedo identificar ese nombre con certeza. Indica el usuario exacto con una mención o su ID.'};
            userId = matches[0].id;
        } else if (!self && !/\b(este servidor|el servidor fue|se creo el servidor)\b/.test(q) && /\b(discord|cuenta|roles tiene|entro|ingreso|se llaman|mismo nombre)\b/.test(q)) {
            return {kind:'datos del servidor',text:'¿De qué usuario hablas? Escribe su nombre de cuenta o apodo exacto.'};
        }
    }
    const target = userId ? guild.members.cache.get(userId) : ctx.member;
    if (userId && target) session.serverUserId = userId;
    const result = text => ({text,kind:'datos del servidor'});
    const full = guild.members.cache.size === guild.memberCount;
    const count = /\b(cuant[oa]s?|numero|cantidad|total)\b/.test(q);
    const server = /\b(servidor|server|aqui|guild|somos)\b/.test(q);
    const members = /\b(personas|miembros|usuarios|gente|integrantes|participantes)\b/.test(q);
    const follow = session.serverTopic === 'members' && /^(?:y )?(?:cuantos? )?(?:bots|humanos|personas reales)(?: hay)?$/.test(q);
    const bots = /\bbots\b/.test(q), humans = /\b(humanos|personas reales|sin bots)\b/.test(q);
    if (count && /\b(baneado|baneos|ban|sanciones|expulsado|muteado)\b/.test(q)) {
        return result('Para consultar sanciones usa /ia en privado con «consulta el historial de @usuario». Solo puedo mostrar sanciones registradas por Nexus y con permisos de moderación.');
    }
    if (count && (roleId || /\b(con (?:este |el |un )?rol|tienen (?:el )?rol)\b/.test(q))) {
        if (!roleId) return result('Menciona el rol con @rol para identificarlo.');
        const role = guild.roles.cache.get(roleId);
        if (!role) return result('No encuentro ese rol.');
        if (!full) return result('No tengo la lista completa de miembros para contar ese rol con exactitud.');
        return result('Hay **'+role.members.size+' miembros** con el rol indicado.');
    }
    if (count && /\b(igual|mismo nombre|se llaman|nombre repetido)\b/.test(q)) {
        if (!userId) return result('Menciona a la persona cuyo nombre quieres comparar.');
        if (!target || !full) return result('No tengo suficientes datos de miembros para hacer esa comparación.');
        const name = target.displayName.normalize('NFC').toLowerCase();
        const total = guild.members.cache.filter(m=>m.displayName.normalize('NFC').toLowerCase()===name).size;
        return result('Hay **'+total+' miembros** con ese mismo nombre visible, incluyendo a la persona mencionada.');
    }
    if (/\b(discord|cuenta)\b/.test(q) && /\b(cuando|antiguedad|hace cuanto|desde cuando|creo|creada)\b/.test(q)) {
        if (!target?.user) return result('No encuentro a esa persona en mi caché.');
        return result('La cuenta se creó <t:'+Math.floor(target.user.createdTimestamp/1000)+':R> (<t:'+Math.floor(target.user.createdTimestamp/1000)+':D>).');
    }
    if (/\b(entro|ingreso|unio|llego|hace cuanto|desde cuando)\b/.test(q) && /\b(servidor|aqui)\b/.test(q)) {
        if (!target?.joinedTimestamp) return result('No tengo la fecha de ingreso de esa persona.');
        return result('Ingresó al servidor <t:'+Math.floor(target.joinedTimestamp/1000)+':R>.');
    }
    if (/\b(que roles|cuales roles|roles tiene|roles tengo)\b/.test(q)) {
        if (!target?.roles) return result('No encuentro a esa persona.');
        const roles = target.roles.cache.filter(r=>r.id!==guild.id);
        return result('Roles: '+(roles.map(r=>r.name.replace(/[@<>]/g,'')).slice(0,30).join(', ') || 'ninguno adicional')+'.');
    }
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
    if (count && /\broles\b/.test(q) && /\b(tiene|tengo)\b/.test(q)) return result(target?.roles ? 'Tiene **'+target.roles.cache.filter(r=>r.id!==guild.id).size+' roles** adicionales.' : 'No encuentro a esa persona.');
    if (count && /\broles\b/.test(q)) return result('Hay **'+guild.roles.cache.filter(r=>r.id!==guild.id).size+' roles** registrados en mi caché, sin contar @everyone.');
    if (/^(?:como se llama|cual es el nombre de) (?:este |el )?(?:servidor|server)$/.test(q)) return result('Este servidor se llama '+guild.name+'.');
    if (/^(?:cuando se creo|cuando fue creado|que antiguedad tiene) (?:este |el )?(?:servidor|server)$/.test(q)) return result('El servidor fue creado el <t:'+Math.floor(guild.createdTimestamp/1000)+':D>.');
    return null;
}
module.exports = {answer,normalizeQuestion};
