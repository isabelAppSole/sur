const { randomUUID } = require('node:crypto');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, escapeMarkdown } = require('discord.js');
const { store, sensitive, InputError } = require('../assistant/store');
const { settings } = require('./preferences');

const roleActions = require('./roles');
const {normalizeInstruction}=require('./language');
const perms = { channelMove:'ManageChannels', channelRolePermission:'ManageRoles', categoryCreate:'ManageChannels', channelLock:'ManageRoles', roleMove:'ManageRoles', roleColor:'ManageRoles', roleRename:'ManageRoles', roleAssign:'ManageRoles', roleRemove:'ManageRoles', channelRename:'ManageChannels', roleInspect:'ViewChannel', channelCreate:'ManageChannels', roleList:'ViewChannel', roleCreate:'ManageRoles', slow: 'ManageChannels', topic: 'ManageChannels', poll:'SendPolls', pin:'PinMessages', ban:'BanMembers', kick:'KickMembers', timeout:'ModerateMembers', untimeout:'ModerateMembers', unban:'BanMembers', history:'ModerateMembers' };
const allowedMentions = { parse: [], repliedUser: false };

// Solo una instrucción explícita del autor. No se ejecutan salidas del modelo, adjuntos o audio.
function parse(text) {
    let raw = text.trim().replace(/^(?:(?:soledad|nexus)[,: ]+|por favor[ ,]+|puedes |podrías |quiero que )+/iu, '').replace(/[.!?]+$/, '');
    if (raw.length > 680 || /[\n\r]/.test(raw)) return null;
    // Alias explícitos de comandos; nunca interpretar código ni ejecutar texto del modelo.
    const command = raw.match(/^(?:ejecuta|usa|aplica|realiza)\s+(?:el\s+comando\s+)?\/?(ban|kick|mute|timeout|unmute|untimeout|unban|slowmode|pin|poll|topic)\s+(.+)$/iu);
    if (command) {
        const aliases = {ban:'banea',kick:'expulsa',mute:'silencia',timeout:'silencia',unmute:'desmutea',untimeout:'desmutea',unban:'desbanea',slowmode:'pon modo lento',pin:'fija mensaje',poll:'crea encuesta',topic:'cambia tema del canal'};
        raw = aliases[command[1].toLowerCase()] + ' ' + command[2];
    }
    const history = raw.match(/^(?:consulta|muestra|muéstrame|ver) (?:el )?(?:historial|sanciones|antecedentes) (?:de )?<@!?(\d{17,20})>$/iu);
    if (history) return {type:'history', target:history[1], label:'Consultar historial de moderación'};
    const unban = raw.match(/^(?:desbanea|quita el ban a)\s+(?:a\s+)?(?:<@!?(\d{17,20})>|(\d{17,20}))$/iu);
    if (unban) return {type:'unban', target:unban[1] || unban[2], label:'Retirar ban al usuario ' + (unban[1] || unban[2])};
    const mod = raw.match(/^(banea|banear|expulsa|expulsar|silencia|silenciar|mutea|mutear|quita el silencio a|desmutea|desmutear)\s+(?:a\s+)?<@!?(\d{17,20})>(?:\s+(?:durante|por)\s+(\d{1,5})\s*(min(?:utos?)?|h(?:oras?)?|d(?:ías?)?))?(?:\s+por\s+(.+))?$/iu);
    if (mod) {
        const verb = mod[1].toLowerCase();
        const type = /^bane/.test(verb) ? 'ban' : /^expuls/.test(verb) ? 'kick' : /^(silencia|mutea)/.test(verb) ? 'timeout' : 'untimeout';
        const duration = Number(mod[3] || 0) * (/^h/i.test(mod[4] || '') ? 3600000 : /^d/i.test(mod[4] || '') ? 86400000 : 60000);
        if (type === 'timeout' && (!duration || duration > 2419200000)) throw new InputError('Indica una duración de 1 minuto a 28 días.');
        if (type !== 'timeout' && duration) throw new InputError('Por ahora solo el silencio admite duración.');
        const reason = mod[5] || 'Sin motivo indicado';
        if (reason.length > 300 || sensitive(reason) || /@|<[#&]/.test(reason)) throw new InputError('Usa un motivo breve sin menciones ni datos privados.');
        return {type, target:mod[2], duration, reason, label:verb + ' al usuario ' + mod[2] + (duration ? ' durante ' + mod[3] + ' ' + mod[4] : '') + ' · ' + reason};
    }
    if (/^(?:muestra|lista|consulta|ver|dime) (?:la )?(?:jerarquía|jerarquia|lista de roles|roles del servidor)$/iu.test(raw)) return {type:'roleList',label:'Consultar jerarquía de roles'};
    const cat=raw.match(/^(?:crea|haz|genera) (?:una )?(?:categoría|categoria|categoria nueva) (?:(?:llamada|nombre) )?([\p{L}\p{N}_ -]{1,80})$/iu);
    if(cat)return {type:'categoryCreate',name:cat[1].trim(),label:'Crear categoría '+cat[1].trim()};
    const lock=raw.match(/^(bloquea|blokea|desbloquea|desblokea) (?:este|el) canal$/iu);
    if(lock)return {type:'channelLock',lock:!/^des/i.test(lock[1]),label:/^des/i.test(lock[1])?'Retirar restricción de envío de @everyone':'Denegar envío de mensajes a @everyone'};
    const rename=raw.match(/^(?:renombra|cambia (?:el )?nombre de) (?:este|el) canal (?:a|por) ([\p{L}\p{N}_ -]{1,80})$/iu);
    if(rename)return {type:'channelRename',name:rename[1].trim(),label:'Renombrar este canal a '+rename[1].trim()};
    const inspect=raw.match(/^(?:dime|muestra|consulta|ver) (?:los )?permisos (?:del|de) (?:rol|rolito) (.{1,100})$/iu);
    if(inspect)return {type:'roleInspect',name:inspect[1].trim(),label:'Consultar permisos del rol '+inspect[1].trim()};
    const ch=raw.match(/^(?:crea|haz|genera|añade) (?:un )?(?:canalito|canalsito|canal) (?:(?:de )?(texto|voz) )?(?:(?:llamado|nombre) )?([\p{L}\p{N}_ -]{1,80})$/iu);
    if(ch) return {type:'channelCreate',name:ch[2].trim(),voice:ch[1]?.toLowerCase()==='voz',label:'Crear canal '+ch[2].trim()+' ('+(ch[1]||'texto')+')'};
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

async function checkTarget(guild, member, me, plan) {
    if (!plan.target || ['unban','history'].includes(plan.type)) return null;
    const target = await guild.members.fetch({user:plan.target,force:true}).catch(()=>null);
    if (!target || target.id === member.id || target.id === me.id || target.id === guild.ownerId)
        throw new InputError('No se puede moderar a ese usuario.');
    if (member.id !== guild.ownerId && member.roles.highest.comparePositionTo(target.roles.highest) <= 0)
        throw new InputError('Tu rol debe estar por encima del usuario.');
    if (me.roles.highest.comparePositionTo(target.roles.highest) <= 0)
        throw new InputError('Mi rol debe estar por encima del usuario.');
    if (plan.type === 'ban' && !target.bannable || plan.type === 'kick' && !target.kickable ||
        ['timeout','untimeout'].includes(plan.type) && !target.moderatable)
        throw new InputError('Discord no permite esa sanción.');
    if (['roleAssign','roleRemove'].includes(plan.type)) {
        const role=await guild.roles.fetch(plan.roleId);
        if(!role||role.managed||role.id===guild.id||me.roles.highest.comparePositionTo(role)<=0||(member.id!==guild.ownerId&&member.roles.highest.comparePositionTo(role)<=0)||!member.permissions.has(role.permissions)||!me.permissions.has(role.permissions))throw new InputError('No podemos gestionar ese rol por su jerarquía o permisos.');
    }
    return target;
}

async function checkRoleEdit(guild,member,me,plan){
    if(!['roleColor','roleRename','roleMove'].includes(plan.type))return null;
    const roles=await guild.roles.fetch(),role=roles.get(plan.roleId);
    if(!role||role.managed||role.id===guild.id||me.roles.highest.comparePositionTo(role)<=0||(member.id!==guild.ownerId&&member.roles.highest.comparePositionTo(role)<=0)||!member.permissions.has(role.permissions)||!me.permissions.has(role.permissions))throw new InputError('No podemos modificar ese rol por sus permisos o jerarquía.');
    if(plan.type==='roleRename'&&roles.some(r=>r.id!==role.id&&r.name.toLowerCase()===plan.name.toLowerCase()))throw new InputError('Ya existe un rol con ese nombre.');
    if(plan.type==='roleMove'){
        const ref=roles.get(plan.referenceId);
        if(!ref||ref.managed||ref.id===guild.id||me.roles.highest.comparePositionTo(ref)<=0||(member.id!==guild.ownerId&&member.roles.highest.comparePositionTo(ref)<=0))throw new InputError('La referencia está fuera de nuestra jerarquía.');
        const position=ref.position+(plan.above?(role.position>ref.position?1:0):(role.position>ref.position?0:-1));
        if(position<1||position>=me.roles.highest.position||(member.id!==guild.ownerId&&position>=member.roles.highest.position))throw new InputError('Posición fuera de la jerarquía permitida.');
        plan.position=position;
    }
    return role;
}
function createActions(memory = store, now = Date.now) {
    const pending = new Map(), limits = new Map();
    async function preview(ctx, question) {
        if (!ctx.guildId || ctx.voice || ctx.hasFile) return null;
        // Explicit moderation requests must not fall through to command help in other AI modes.
        const explicitModeration = /^(?:banea|banear|expulsa|expulsar|silencia|silenciar|mutea|mutear|desmutea|desmutear|desbanea)\s+/iu.test(normalizeInstruction(question));
        if (ctx.mode === 'wiki') return null; // Las órdenes explícitas funcionan también en estudio, código y análisis.
        question = normalizeInstruction(question);
        let plan = roleActions.parseRole(question) || parse(question);
        if (!plan) {
            const raw = question.trim().replace(/^(?:(?:soledad|nexus)[,: ]+|por favor[ ,]+|puedes |podrías |quiero que )+/iu,'').replace(/[.!?]+$/,'');
            const m = raw.match(/^(banea|banear|expulsa|expulsar|silencia|silenciar|mutea|mutear|desmutea|desmutear)\s+(?:a\s+)?(.+?)(\s+(?:durante|por)\s+.+)?$/iu);
            if (m && !/[\r\n<>@]/.test(m[2])) {
                const name = m[2].trim().toLowerCase();
                if (!name || name.length > 100) throw new InputError('Indica el nombre exacto o menciona al usuario.');
                const found = await ctx.guild.members.search({query:m[2].trim(),limit:100}).catch(()=>null);
                if (!found) throw new InputError('No pude buscar miembros. Usa una mención.');
                const matches = [...found.values()].filter(u=>[u.user.username,u.user.globalName,u.displayName].some(n=>n?.toLowerCase()===name));
                if (matches.length!==1) throw new InputError(matches.length?'Hay varios miembros con ese nombre. Usa una mención.':'No encontré un miembro con ese nombre exacto. Usa una mención.');
                plan = parse(m[1]+' <@'+matches[0].id+'>'+(m[3]||''));
                if (plan) plan.label = plan.label.replace(matches[0].id, matches[0].displayName + ' (' + matches[0].id + ')');
            }
        }
        if (!plan) {
            const m=question.match(/^(?:dale|ponle|asigna|quita|retira)\s+(?:el\s+)?(?:rol|rolito)\s+(.+?)\s+a\s+(.+?)\s*$/iu);
            if(m){
                const roles=await ctx.guild.roles.fetch();
                const ref=m[1].match(/^<@&(\d{17,20})>$/)?.[1];
                const matches=roles.filter(r=>ref?r.id===ref:r.name.toLowerCase()===m[1].toLowerCase());
                if(matches.size!==1)throw new InputError('Indica un rol exacto y único.');
                const role=matches.first();
                const id=m[2].match(/^<@!?(\d{17,20})>$/)?.[1];
                const found=id?await ctx.guild.members.fetch(id).then(x=>[x]).catch(()=>[]):[...(await ctx.guild.members.search({query:m[2],limit:100})).values()].filter(x=>[x.user.username,x.user.globalName,x.displayName].some(n=>n?.toLowerCase()===m[2].toLowerCase()));
                if(found.length!==1)throw new InputError('Indica un usuario exacto o una mención.');
                const remove=/^(quita|retira)/i.test(question);
                plan={type:remove?'roleRemove':'roleAssign',target:found[0].id,roleId:role.id,label:(remove?'Retirar ':'Asignar ')+role.name+' · '+found[0].user.username};
            }
        }
        if (!plan) {
            const edit=question.match(/^(?:cambia|canbia|modifica)\s+(?:el\s+)?color(?:cito)?\s+(?:del|de)\s+(?:rol|rolito)\s+(.+?)\s+(?:a|por)\s+(\S+)$/iu);
            const rename=question.match(/^(?:renombra|renonbra)\s+(?:el\s+)?(?:rol|rolito)\s+(.+?)\s+(?:a|por)\s+(.+)$/iu);
            const m=edit||rename;
            if(m){
                const roles=await ctx.guild.roles.fetch();
                const matches=roles.filter(r=>r.name.toLowerCase()===m[1].trim().toLowerCase());
                if(matches.size!==1)throw new InputError('Indica un nombre de rol exacto y único.');
                const role=matches.first(),value=m[2].trim();
                if(!edit&&(!value||value.length>100||/[@<>\r\n]/.test(value)))throw new InputError('Nombre inválido.');
                const color=edit?roleActions.parseColor(value):null;
                plan={type:edit?'roleColor':'roleRename',roleId:role.id,name:value,color,label:edit?'Cambiar color de '+role.name+' a #'+color.toString(16).padStart(6,'0'):'Renombrar '+role.name+' a '+value};
            }
        }
        if (!plan) {
            const move=question.match(/^(?:mueve|muebe|coloca|pon) (?:el )?(?:rol|rolito) (.+?) (encima|ensima|arriba|debajo|devajo|abajo) (?:del|de) (?:rol )?(.+)$/iu);
            if(move){
                const roles=await ctx.guild.roles.fetch();
                const find=name=>roles.filter(r=>r.name.toLowerCase()===name.trim().toLowerCase());
                const a=find(move[1]),b=find(move[3]);
                if(a.size!==1||b.size!==1||a.first().id===b.first().id)throw new InputError('Indica dos roles distintos con nombres exactos y únicos.');
                plan={type:'roleMove',roleId:a.first().id,referenceId:b.first().id,above:/^(encima|ensima|arriba)$/i.test(move[2]),label:'Mover '+a.first().name+' '+move[2]+' de '+b.first().name};
            }
        }
        if (!plan) {
            const move=question.match(/^(?:mueve|muebe|pon|coloca) (?:este|el) canal (?:a|en) (?:la )?(?:categoría|categoria) (.+)$/iu);
            const perm=question.match(/^(permite|permit[eé]le|deniega|impide|restaura) (?:al )?(?:rol|rolito) (.+?) (?:el permiso de )?(escribir|enviar mensajes|ver el canal|leer mensajes) (?:en este canal|aquí|aqui)$/iu);
            if(move){
                const channels=await ctx.guild.channels.fetch();
                const matches=channels.filter(c=>c?.type===ChannelType.GuildCategory&&c.name.toLowerCase()===move[1].trim().toLowerCase());
                if(matches.size!==1)throw new InputError('Indica una categoría exacta y única.');
                plan={type:'channelMove',categoryId:matches.first().id,label:'Mover este canal a '+matches.first().name};
            }else if(perm){
                const roles=await ctx.guild.roles.fetch();
                const matches=roles.filter(r=>r.name.toLowerCase()===perm[2].trim().toLowerCase());
                if(matches.size!==1)throw new InputError('Indica un rol exacto y único.');
                const permission=/^ver/i.test(perm[3])?'ViewChannel':/^leer/i.test(perm[3])?'ReadMessageHistory':'SendMessages';
                const value=/^restaura/i.test(perm[1])?null:/^permit/i.test(perm[1]);
                plan={type:'channelRolePermission',roleId:matches.first().id,permission,value,label:perm[1]+' '+perm[3]+' al rol '+matches.first().name+' en este canal'};
            }
        }
        if (!plan && explicitModeration) throw new InputError('Entendí que quieres moderar a alguien. Indica su nombre exacto o mención y, para silenciar, la duración.');
        if (!plan) return null;
        const owner = ctx.user.id;
        let rate = limits.get(owner);
        if (!rate || rate.until <= now()) {
            rate = {count:0,until:now()+60000};
            limits.set(owner,rate);
            setTimeout(()=>{ if (limits.get(owner) === rate) limits.delete(owner); },60000).unref();
        }
        if (++rate.count > 6) throw new InputError('Espera ' + Math.ceil((rate.until-now())/1000) + ' s para proponer otra acción.');
        if (!plan.target && plan.type !== 'pin' && plan.type !== 'channelLock' && (sensitive(plan.label) || /@|<[\u0023&]/.test(plan.label)))
            throw new InputError('No publiques datos personales ni menciones en una acción.');
        if (!settings(await memory.get(ctx.guildId)).actions) throw new InputError('Las acciones están desactivadas en este servidor.');
        authorize(ctx.channel, ctx.member, ctx.guild.members.me, plan);
        if (plan.type === 'roleInspect') {
            const roles=await ctx.guild.roles.fetch();
            const matches=roles.filter(r=>r.name.toLowerCase()===plan.name.toLowerCase());
            if(matches.size!==1)throw new InputError('Indica un nombre de rol exacto y único.');
            const role=matches.first();
            return {allowedMentions,content:'**Permisos de '+escapeMarkdown(role.name)+'**\n'+(role.permissions.toArray().join(', ')||'Sin permisos explícitos').slice(0,1600)+'\nLos permisos efectivos dependen del canal y los demás roles.'};
        }
        if (plan.type === 'roleList') {
            const roles=await ctx.guild.roles.fetch();
            return {allowedMentions,content:'**Jerarquía de roles (mayor a menor)**\n'+[...roles.values()].sort((a,b)=>b.comparePositionTo(a)).slice(0,30).map(r=>escapeMarkdown(r.name)+' · '+r.position).join('\n').slice(0,1800)+(roles.size>30?'\n… más roles':'')};
        }
        if (plan.type === 'history') {
            if (!ctx.private) throw new InputError('Consulta el historial con /ia y privado:true.');
            const state = await memory.get(ctx.guildId);
            const rows = (state.nexusModeration || []).filter(x => x.target === plan.target && x.at >= now() - 90 * 86400000).slice(-10).reverse();
            return {allowedMentions, content: rows.length ? '**Historial de Nexus**\n' + rows.map(x => new Date(x.at).toISOString().slice(0,10) + ' · ' + x.type).join('\n') : 'No hay sanciones registradas por Nexus para ese usuario.'};
        }
        if (plan.type === 'roleCreate') await roleActions.validateRole(ctx.guild, ctx.member, ctx.guild.members.me, plan);
        await checkRoleEdit(ctx.guild,ctx.member,ctx.guild.members.me,plan);
        await checkTarget(ctx.guild, ctx.member, ctx.guild.members.me, plan);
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
            const target = await checkTarget(i.guild, member, me, plan);
            const reason = 'Nexus · Confirmado por ' + p.owner + (plan.reason ? ' · ' + plan.reason : '');
            const editRole=await checkRoleEdit(i.guild,member,me,plan);
            switch (plan.type) {
                case 'channelMove': {
                    const category=await i.guild.channels.fetch(plan.categoryId,{force:true});
                    if(category?.type!==ChannelType.GuildCategory||!category.permissionsFor(member)?.has(['ViewChannel','ManageChannels'])||!category.permissionsFor(me)?.has(['ViewChannel','ManageChannels']))throw new InputError('No podemos gestionar esa categoría.');
                    await channel.setParent(category.id,{lockPermissions:false,reason});break;
                }
                case 'channelRolePermission': {
                    const role=await i.guild.roles.fetch(plan.roleId);
                    if(!role||role.managed||role.id===i.guild.id||me.roles.highest.comparePositionTo(role)<=0||(member.id!==i.guild.ownerId&&member.roles.highest.comparePositionTo(role)<=0)||!member.permissions.has(role.permissions)||!me.permissions.has(role.permissions)||!channel.permissionsFor(member)?.has(['ManageChannels',plan.permission])||!channel.permissionsFor(me)?.has(['ManageChannels',plan.permission]))throw new InputError('No podemos modificar ese permiso por la jerarquía o los permisos actuales.');
                    await channel.permissionOverwrites.edit(role,{[plan.permission]:plan.value},{reason});break;
                }
                case 'roleMove': await editRole.setPosition(plan.position,{reason}); break;
                case 'categoryCreate': {
                    const channels=await i.guild.channels.fetch();
                    if(channels.some(c=>c?.type===ChannelType.GuildCategory&&c.name.toLowerCase()===plan.name.toLowerCase()))throw new InputError('Ya existe esa categoría.');
                    await i.guild.channels.create({name:plan.name,type:ChannelType.GuildCategory,reason});break;
                }
                case 'channelLock': {
                    if(!member.permissions.has('ManageChannels')||!me.permissions.has('ManageChannels'))throw new InputError('Ambos necesitamos Gestionar canales.');
                    await channel.permissionOverwrites.edit(i.guild.roles.everyone,{SendMessages:plan.lock?false:null},{reason});break;
                }
                case 'roleColor': await editRole.setColor(plan.color,reason); break;
                case 'roleRename': await editRole.setName(plan.name,reason); break;
                case 'channelRename': await channel.setName(plan.name,reason); break;
                case 'channelCreate': {
                    const channels=await i.guild.channels.fetch();
                    if(channels.some(c=>c?.name.toLowerCase()===plan.name.toLowerCase()))throw new InputError('Ya existe un canal con ese nombre.');
                    await i.guild.channels.create({name:plan.name,type:plan.voice?ChannelType.GuildVoice:ChannelType.GuildText,reason});break;
                }
                case 'roleAssign': await target.roles.add(plan.roleId,reason); break;
                case 'roleRemove': await target.roles.remove(plan.roleId,reason); break;
                case 'roleCreate': await roleActions.executeRole(i.guild, member, me, plan, reason); break;
                case 'unban': await i.guild.members.unban(plan.target, reason); break;
                case 'ban': await target.ban({reason}); break;
                case 'kick': await target.kick(reason); break;
                case 'timeout': await target.timeout(plan.duration, reason); break;
                case 'untimeout': await target.timeout(null, reason); break;
                case 'slow': await channel.setRateLimitPerUser(plan.seconds, reason); break;
                case 'topic': await channel.setTopic(plan.text, reason); break;
                case 'pin': await (await channel.messages.fetch(plan.id)).pin(reason); break;
                case 'poll':
                    await channel.send({ poll:{ question:{text:plan.question}, answers:plan.options.map(text=>({text})),
                        duration:24, allowMultiselect:false }, allowedMentions });
                    break;
                default: throw new InputError('Acción no reconocida.');
            }
            let historyFailed = false;
            if (plan.target) {
                try {
                    await memory.update(p.guild, state => {
                        const cutoff = now() - 90 * 86400000;
                        state.nexusModeration = (state.nexusModeration || []).filter(x => x.at >= cutoff).slice(-499);
                        state.nexusModeration.push({target:plan.target, type:plan.type, at:now()});
                    });
                } catch (err) { historyFailed = true; console.warn('Nexus moderation history:', err.code || err.name); }
            }
            if (target) void target.send({content:'Moderación en ' + i.guild.name + ': ' + plan.label, allowedMentions}).catch(()=>{});
            return finish('✓ Acción completada · ' + escapeMarkdown(plan.label) + (historyFailed ? '\nNo pude guardar el historial.' : ''));
        } catch (err) { return finish(err instanceof InputError ? err.message : 'No pude confirmar el cambio. Comprueba el canal y sus permisos.'); }
    }
    return { preview, run };
}
module.exports = { parse, authorize, createActions, actions:createActions() };
