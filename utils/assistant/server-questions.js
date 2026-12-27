const { PermissionFlagsBits } = require('discord.js');
const aliases = {
    cuantos:['cuantos','cuantoss','cuantoz','kuantos','cuantso','cuatos','cuants','cntos'],
    cuantas:['cuantas','kuantas','cuatnas','cntas','cuatas'],
    personas:['personas','perzonas','persnas','personaz','perosnas','personass','pers'],
    miembros:['miembros','mienbros','miembors','miembos','miembross'],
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
    cuanto:['cuanto','kuanto','cuato','cnto'],
    permisos:['permisos','permizos','perms','permiso'],
    propietario:['propietario','propietaro','owner'],
    dueno:['dueno','dueñio','duenio'],
    llamada:['llamada','yam ada','llamda','llamadas','call'],
    conectados:['conectados','conetados','conectad os','online'],
    ingreso:['ingreso','ingrezo','ingres o'],
    experiencia:['experiencia','experiensia','xp'],
    nivel:['nivel','nibel','lvl','level']
};
const dictionary = new Map();
for (const [canonical, variants] of Object.entries(aliases)) {
    for (const variant of variants) dictionary.set(variant, canonical);
}
// Conservative spelling correction for read-only question vocabulary.
const fuzzyTerms = ['cuantos','cuantas','personas','miembros','usuarios','servidor','canales','roles','humanos','discord','permisos','propietario','conectados','llamada','antiguedad','experiencia','baneado','expulsado','muteado'];
function oneEdit(a,b) {
    if (Math.abs(a.length-b.length)>1) return false;
    if (a.length===b.length) {
        const diffs=[];
        for(let i=0;i<a.length;i++) if(a[i]!==b[i]) diffs.push(i);
        return diffs.length===1 || (diffs.length===2 && diffs[1]===diffs[0]+1 && a[diffs[0]]===b[diffs[1]] && a[diffs[1]]===b[diffs[0]]);
    }
    if(a.length>b.length) [a,b]=[b,a];
    let i=0,j=0,skipped=0;
    while(i<a.length && j<b.length) { if(a[i]===b[j]) {i++;j++;} else {j++;if(++skipped>1)return false;} }
    return true;
}
function correctVocabulary(word) {
    if(word.length<6 || word.length>20 || !/^[a-z]+$/.test(word) || dictionary.has(word) || fuzzyTerms.includes(word)) return word;
    const matches=fuzzyTerms.filter(term=>oneEdit(word,term));
    return matches.length===1 ? matches[0] : word;
}
function normalizeQuestion(question) {
    return String(question).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
        .replace(/[¿?¡!.,;:]/g,' ').replace(/\s+/g,' ').trim()
        .split(' ').map(word => dictionary.get(word) || dictionary.get(word.replace(/(.)\1{2,}/g,'$1')) || correctVocabulary(word))
        .join(' ').replace(/\b(?:q|ke)\b/g,'que')
        .replace(/\b(?:plis|pls|xfa|porfa|por favor)\b/g,'')
        .replace(/\s+/g,' ').trim();
}
function answer(ctx, question, session, state = {}) {
    if (session.serverGuildId !== ctx.guildId) {
        delete session.serverUserId;
        delete session.serverTopic;
        session.serverGuildId = ctx.guildId;
    }
    // Split explicit boundaries and conjunctions followed by interrogative phrases.
    const parts = String(question).split(/(?:\?\s*(?:y\s+)?(?=¿|(?:que|qué|cuanto|cuánto|cuantos|cuántos|cuando|cuándo|quien|quién|cual|cuál)\b)|\s+y\s+(?=(?:qu[eé] roles|cu[aá]nt[oa]s? (?:roles|bots|humanos|miembros)|cu[aá]ndo (?:entr[oó]|ingres[oó])|hace cu[aá]nto)\b))/i).map(p=>p.trim()).filter(Boolean);
    if (parts.length > 1 && parts.length <= 4) {
        const draft = {...session};
        const replies = parts.map(p=>answerSingle(ctx,p,draft,state));
        if (replies.every(r=>r && typeof r.text==='string')) {
            Object.assign(session,draft);
            return {kind:'datos del servidor',text:replies.map((r,i)=>(i+1)+'. '+r.text).join('\n')};
        }
        return null;
    }
    return answerSingle(ctx,question,session,state);
}
function answerSingle(ctx, question, session, state = {}) {
    const q = normalizeQuestion(question).replace(/\b(?:silenciado|silensiado|mutiado|muteao)\b/g,'muteado').replace(/\b(?:banneado|baneao|vaneao)\b/g,'baneado').replace(/\b(?:conectao|conectadoss)\b/g,'conectados').replace(/\b(?:antigueda|antiguedad)\b/g,'antiguedad').replace(/\b(?:cuanta jente|cuanta gente)\b/g,'cuantas personas')
        .replace(/\b(?:cuantos integrantes|cuantos participantes|cuantos miembros somos)\b/g,'cuantos miembros')
        .replace(/\b(?:fecha de creacion|fecha en que se creo)\b/g,'cuando se creo')
        .replace(/\b(?:se incorporo|se registro en el servidor|se unio)\b/g,'entro')
        .replace(/\b(?:canales de audio|canales de voz|chat de voz)\b/g,'voz')
        .replace(/\b(?:numero de|cantidad de)\b/g,'cuantos')
        .replace(/\b(?:que rango tiene|que rangos tiene)\b/g,'que roles tiene');
    if (/^(?:no |ejecuta |usa |aplica |banea |expulsa |silencia )/.test(q)) return null;
    const guild = ctx.guild || ctx.client?.guilds?.cache?.get(ctx.guildId);
    if (!guild || !ctx.guildId || guild.id !== ctx.guildId) return null;
    let userId = question.match(/<@!?(\d{17,20})>/)?.[1] || question.match(/\b(?:usuario|id)\s+(\d{17,20})\b/i)?.[1];
    let roleId = question.match(/<@&(\d{17,20})>/)?.[1];
    const contextual = /^(?:y |tambien )?(?:que roles tiene|cuando entro|hace cuanto esta en discord|desde cuando esta aqui|cuantos roles tiene|cuantas veces fue baneado|cuantas veces fue muteado|que permisos tiene)(?: el| ella| esa persona)?$/.test(q);
    if (!userId && contextual && session.serverUserId && guild.members.cache.has(session.serverUserId)) userId = session.serverUserId;
    const mentions = [...new Set([...question.matchAll(/<@!?(\d{17,20})>/g)].map(m=>m[1]))];
    const reply = text => ({text,kind:'datos del servidor'});
    if (mentions.length === 2 && /\b(quien|compara|diferencia)\b/.test(q)) {
        const pair = mentions.map(id=>guild.members.cache.get(id));
        if (pair.some(m=>!m)) return reply('No tengo los datos de ambos miembros.');
        const field = /\broles\b/.test(q) ? m=>m.roles.cache.size-1 : /\b(servidor|entro|ingreso)\b/.test(q) ? m=>m.joinedTimestamp : /\b(discord|cuenta|antiguedad)\b/.test(q) ? m=>m.user.createdTimestamp : null;
        if (!field) return reply('Puedo comparar antigüedad de cuenta, ingreso al servidor o cantidad de roles.');
        const [a,b] = pair.map(field);
        if (!Number.isFinite(a)||!Number.isFinite(b)) return reply('Faltan datos para comparar.');
        const roles = /\broles\b/.test(q);
        return reply(roles ? 'Primer usuario: '+a+' roles. Segundo: '+b+' roles.' : 'Primer usuario: <t:'+Math.floor(a/1000)+':D>. Segundo: <t:'+Math.floor(b/1000)+':D>.');
    }
    if (/\b(cuantos|cuantas|cantidad|total)\b/.test(q) && /\b(llamada|voz|conectados|online)\b/.test(q)) {
        if (/\b(llamada|voz)\b/.test(q)) {
            const visible = guild.voiceStates.cache.filter(v=>v.channel && v.channel.permissionsFor(ctx.member)?.has(PermissionFlagsBits.ViewChannel) && v.channel.permissionsFor(guild.members.me)?.has(PermissionFlagsBits.ViewChannel));
            return reply('Hay '+visible.size+' usuarios en canales de voz visibles para ambos.');
        }
        return reply('No puedo dar un total fiable de usuarios conectados sin datos completos de presencia.');
    }
    if (!roleId && /\brol\b/.test(q)) {
        const name = q.match(/\brol\s+(.+?)(?:\s+(?:hay|tienen|en el servidor))?$/)?.[1];
        if (name) {
            const roles = guild.roles.cache.filter(r=>r.name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()===name);
            if (roles.size===1) roleId=roles.first().id;
        }
    }
    if (/^(?:quien es (?:el )?(?:dueno|propietario)|quien creo) (?:de )?(?:este |el )?servidor$/.test(q)) {
        const owner = guild.members.cache.get(guild.ownerId);
        return reply(owner ? 'El propietario es '+owner.user.username.replace(/[@<>]/g,'')+'.' : 'El ID del propietario es '+guild.ownerId+'.');
    }
    if (/^(?:cual es (?:el )?id|id) (?:de )?(?:este |el )?servidor$/.test(q)) return reply('ID del servidor: '+guild.id);
    const personalQuery = /\b(discord|cuenta|entro|ingreso|unio|llego|roles tiene|roles tengo|cuantos roles|se llaman|mismo nombre|baneado|hace cuanto|desde cuando|permisos|nivel|experiencia|mensajes|muteado|expulsado|es bot|id de|nombre de usuario)\b/.test(q);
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
    if (userId && !target) return reply('No encuentro ese usuario entre los miembros disponibles del servidor.');
    if (userId && target) session.serverUserId = userId;
    if (userId && /\bes bot\b/.test(q)) return reply(target.user.bot ? 'Es una cuenta de bot.' : 'Es una cuenta de usuario, no un bot.');
    if (userId && /\b(id de|identificador de)\b/.test(q)) return reply('ID del usuario: '+target.id);
    if (userId && /\bnombre de usuario\b/.test(q)) return reply('Nombre de cuenta: '+target.user.username.replace(/[@<>]/g,'')+'.');
    const result = text => ({text,kind:'datos del servidor'});
    const full = guild.members.cache.size === guild.memberCount;
    const count = /\b(cuant[oa]s?|numero|cantidad|total)\b/.test(q);
    const server = /\b(servidor|server|aqui|guild|somos)\b/.test(q);
    const members = /\b(personas|miembros|usuarios|gente|integrantes|participantes)\b/.test(q);
    const follow = session.serverTopic === 'members' && /^(?:y )?(?:cuantos? )?(?:bots|humanos|personas reales)(?: hay)?$/.test(q);
    const bots = /\bbots\b/.test(q), humans = /\b(humanos|personas reales|sin bots)\b/.test(q);
    if (count && /\b(baneado|baneos|ban|sanciones|expulsado|muteado)\b/.test(q)) {
        if (!ctx.private || !ctx.channel?.permissionsFor(ctx.member)?.has(PermissionFlagsBits.ModerateMembers)) return result('Consulta el historial en privado con permisos de moderación.');
        if (!userId) return result('Identifica al usuario por nombre o mención.');
        const type = /\b(baneado|baneos|ban)\b/.test(q) ? 'ban' : /\bexpulsado\b/.test(q) ? 'kick' : /\bmuteado\b/.test(q) ? 'timeout' : null;
        const rows = (state.nexusModeration || []).filter(x=>x.target===userId && x.at>=Date.now()-90*86400000 && (!type||x.type===type));
        return result('Nexus registra '+rows.length+' acciones coincidentes en su historial conservado de los últimos 90 días (máximo 500 registros del servidor). No incluye sanciones externas.');
    }
    if (/\b(permisos)\b/.test(q) && /\b(tiene|tengo)\b/.test(q)) {
        if (!target || (target.id!==ctx.member?.id && (!ctx.private || !ctx.member?.permissions?.has(PermissionFlagsBits.ManageRoles)))) return result('Para consultar permisos ajenos necesitas una consulta privada y Gestionar roles.');
        return result('Permisos generales: '+target.permissions.toArray().join(', ')+'. Los permisos por canal pueden variar.');
    }
    if (/\b(nivel|experiencia|mensajes|tiempo en llamada)\b/.test(q) && /\b(tiene|tengo|cuanto|cuantos|cuantas)\b/.test(q)) return result('Todavía no tengo conectada una fuente verificable para esa estadística.');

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
    if (/\b(entro|entre|ingreso|ingrese|unio|llego|hace cuanto|desde cuando)\b/.test(q) && (/\b(servidor|aqui)\b/.test(q) || contextual)) {
        if (!target?.joinedTimestamp) return result('No tengo la fecha de ingreso de esa persona.');
        return result('Ingresó al servidor <t:'+Math.floor(target.joinedTimestamp/1000)+':R>.');
    }
    if (!count && /\b(que roles|cuales roles|roles tiene|roles tengo)\b/.test(q)) {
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
module.exports = {answer,normalizeQuestion,oneEdit};
