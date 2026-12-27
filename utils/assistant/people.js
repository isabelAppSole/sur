const {PermissionFlagsBits,escapeMarkdown} = require('discord.js');
const {randomUUID}=require('node:crypto');
const {norm,sensitive,InputError} = require('./store');
const {lookup,closeName} = require('./figures');
const identityPattern = /^(?:(?:es|su id es|id|su id)\s*:?\s*)?(?:<@!?(\d{17,20})>|(\d{17,20}))(?:\s*[,;:]?\s+(.+))?$/iu;
const intro = /^(?:(?:oye|hey|hola|sole|soledad|dime|sabes|porfa|me dices) )*(?:(?:qn|qien|kien|quien|quiem|qen|kn) (?:es|esl|ez|es la|fue)|conoces a|que sabes (?:de|sobre)|hablame de|cuentame sobre) (.+)$/;
const local = text=>({kind:'datos del servidor',text});
const safe = s=>escapeMarkdown(String(s).replace(/[@<>\r\n]/g,'').slice(0,60));
const admin = ctx=>ctx.member?.permissions?.has?.(PermissionFlagsBits.ManageGuild) === true;
const canEdit = (ctx,id)=>admin(ctx) || ctx.user.id===id;
const shortName = value=>/^[\p{L}][\p{L}\p{N} ._'-]{0,39}$/u.test(value) && !sensitive(value);
const names = m=>[m.displayName,m.user.username,m.user.globalName].filter(Boolean).map(norm);
const account = m=>safe(m.displayName || m.user.username)+' ('+safe(m.user.username)+')';
const identity = raw=>raw.trim().replace(/[¿?¡!]+/g,'').match(identityPattern);
const idOf = match=>match && (match[1] || match[2]);
async function verify(guild,id) {
    try {
        const member=await guild.members.fetch({user:id,force:true});
        return member?.id===id && member.guild?.id===guild.id ? member : null;
    } catch { return null; }
}
const missing='No pude comprobar que esa cuenta esté en este servidor. Revisa la mención o el ID.';
const instructions='Dime su mención o ID de Discord y, si quieres, un dato público breve. Por ejemplo «@usuario coordina eventos». Evita datos personales.';
const stop='Puedes decir «cancelar» para dejarlo aquí.';
async function people({ctx,question,session,state,memory,now,valid,search}) {
    const guild=ctx.guild;
    if (!guild?.members?.cache || guild.id!==ctx.guildId || ctx.voice) return null;
    const q=norm(question);
    const pending=session.person?.until>now() ? session.person : null;
    delete session.person;
    const remember = data=>{
        if (!state.paused) session.person={...data,until:now()+5*60000};
    };
    // Los borradores viven en la sesión del autor. Solo una confirmación explícita
    // publica la ficha en el estado de este servidor.
    const records=state.paused ? [] : state.people || [];
    const writable=!state.paused && !state.unavailable;
    const propose=(m,alias,note='')=>{
        if (!writable) return local('La memoria no está disponible. No guardé nada.');
        if (!canEdit(ctx,m.id) || (!admin(ctx) && !names(m).includes(norm(alias)))) return local('Puedes publicar tu propia ficha con tu nombre de Discord. Para otros nombres se necesita Administrar servidor. No guardé nada.');
        note=note.trim().replace(/^[,:; -]+/,'');
        if (!shortName(alias) || note.length>160 || sensitive(note) || /[<>@\x00-\x1f]|https?:|www\.|discord\.gg|\d{5}|\b(?:direccion|telefono|edad|vive en|salud|correo|clave|token|anos de edad)\b/i.test(norm(note)) || /[<>@\x00-\x1f]|https?:|www\.|discord\.gg/i.test(note))
            return local('Usa un nombre corto y solo información pública del servidor, sin enlaces, contactos ni menciones extra. No guardé nada.');
        const old=records.find(r=>r.id===m.id);
        remember({stage:'save',id:m.id,alias,note,version:old?.version || null});
        return local('¿'+(old?'Reemplazo':'Guardo')+' la ficha pública de **'+safe(alias)+'** para '+account(m)+' en este servidor?'+
            (note?'\n'+escapeMarkdown(note):'')+'\nResponde «guardar» o «cancelar».');
    };
    if (pending && /^(cancelar|cancela|dejalo|olvidalo|no|no gracias)$/.test(q)) return local('Listo, no cambié ninguna ficha.');
    if (pending?.stage==='save' && q==='si') {
        remember(pending);
        return local('Para publicar la ficha en este servidor escribe «guardar». Para descartarla, «cancelar».');
    }
    if (pending?.stage==='save' && /^(guardar|si guarda|si guardar|confirmo|si confirmo|si guardala)$/.test(q)) {
        const {id,alias,note,version}=pending;
        if (!writable || !canEdit(ctx,id) || !await verify(guild,id)) return local('No pude verificar la cuenta o tus permisos. No guardé nada.');
        await memory.update(ctx.guildId,s=>{
            if (s.paused || !valid() || !canEdit(ctx,id) || pending.until<=now()) throw new InputError('La sesión cambió. Pregúntame otra vez.');
            const list=s.people ||= [];
            if ((list.find(r=>r.id===id)?.version || null)!==version) throw new InputError('La ficha cambió. Revísala antes de reemplazarla.');
            if (list.some(r=>r.id!==id && norm(r.alias)===norm(alias))) throw new InputError('Ese nombre ya corresponde a otra ficha. Usa un apodo distinto.');
            if (list.length>=500 && !version) throw new InputError('El servidor ya tiene 500 fichas.');
            s.people=[...list.filter(r=>r.id!==id),{id,alias,note,version:randomUUID()}];
        });
        session.serverUserId=id;
        session.serverGuildId=ctx.guildId;
        session.serverPersonUntil=now()+5*60000;
        return local('Guardé la ficha de **'+safe(alias)+'** solo para este servidor. Para quitarla di «borra la ficha de '+safe(alias)+'».');
    }
    if (/^(?:borra|olvida|elimina) (?:mi ficha|la ficha de .+)$/.test(q)) {
        const id=q.endsWith(' mi ficha') ? ctx.user.id : records.find(r=>norm(r.alias)===q.split(' ficha de ')[1])?.id;
        if (!id || !canEdit(ctx,id) || !writable) return local('No encontré una ficha que puedas eliminar.');
        await memory.update(ctx.guildId,s=>{
            if (s.paused || !valid() || !canEdit(ctx,id)) throw new InputError('No pude eliminar la ficha.');
            s.people=(s.people || []).filter(r=>r.id!==id);
        });
        return local('La ficha ya no está en la memoria de este servidor.');
    }
    const celebrity=f=>{
        delete session.serverUserId;
        remember({stage:'public',name:f.name});
        return {kind:'biblioteca',text:'**'+f.name+'** · '+f.role+'. '+f.detail};
    };
    const show=async(id,alias,extra)=>{
        const m=await verify(guild,id);
        if (!m) return local(missing);
        session.serverUserId=id;
        session.serverGuildId=ctx.guildId;
        session.serverPersonUntil=now()+5*60000;
        const saved=records.find(r=>r.id===id);
        const title=alias || saved?.alias || (shortName(m.displayName || '') ? m.displayName : m.user.username);
        if (extra!==undefined) return propose(m,title,extra);
        const text='**'+account(m)+'** es '+(m.user.bot?'un bot':'miembro')+' de este servidor.';
        if (writable && canEdit(ctx,id)) remember({stage:'detail',id,alias:title});
        return local(text+(saved?.note?'\nFicha del servidor · '+escapeMarkdown(saved.note):'')+
            (writable && canEdit(ctx,id)?'\nSi quieres '+(saved?'actualizar':'añadir')+' información pública, dime «dato: organiza partidas».':''));
    };
    if (pending?.stage==='detail' && /^(dato|actualiza|recuerda)\s*:/i.test(question))
        return show(pending.id,pending.alias,question.replace(/^[^:]+:/,'').trim());
    if (/^(?:dato|actualiza|recuerda)\s*:/i.test(question) || q==='guardar')
        return local('No hay una ficha pendiente. Pregúntame primero por la persona.');
    const follow = q.match(/^(?:y )?(?:que rol(?:es)? tiene|cual(?:es)? (?:es|son) su(?:s)? rol(?:es)?|dime su(?:s)? rol(?:es)?|cuando (?:entro|se unio)(?: al servidor)?|es (?:un )?bot|cual es su id|que permisos tiene)$/);
    if (follow && session.serverGuildId===ctx.guildId && session.serverUserId && session.serverPersonUntil>now() && !state.paused) {
        const m=await verify(guild,session.serverUserId);
        if (!m) { delete session.serverUserId; return local(missing); }
        session.serverPersonUntil=now()+5*60000;
        if (pending?.stage==='detail') remember(pending);
        const name=account(m);
        if (/rol/.test(q)) {
            const roles=[...m.roles.cache.values()].filter(r=>r.id!==guild.id).sort((a,b)=>b.position-a.position);
            return local(name+(roles.length?' tiene '+roles.length+' rol(es): '+roles.slice(0,25).map(r=>safe(r.name)).join(', ')+(roles.length>25?'…':'')+'.':' no tiene roles adicionales a @everyone.'));
        }
        if (/cuando/.test(q)) return local(name+(m.joinedTimestamp?' se unió al servidor <t:'+Math.floor(m.joinedTimestamp/1000)+':D>.':' no tiene fecha de ingreso disponible.'));
        if (/bot/.test(q)) return local(name+(m.user.bot?' es un bot.':' no es un bot.'));
        if (/ id$/.test(q)) return local('El ID de '+name+' es '+m.id+'.');
        return local('Los permisos de '+name+' dependen del canal. Puedo decirte sus roles.');
    }
    if (follow && !session.serverUserId && !pending && !/permisos/.test(q)) return local('¿De qué persona hablas? Dime su nombre o mención.');
    let identified=identity(question);
    if (!identified && pending?.stage==='identify') {
        const named=question.replace(/^(?:su nombre es |se llama )/i,'').replace(/,? y su id es /i,' id ').match(/^(.{1,40}?)\s+(?:es|tiene el id|con id|id)\s*:?\s*(.+)$/iu);
        if (named && norm(named[1])===norm(pending.alias)) identified=identity(named[2]);
    }
    if (pending?.stage==='identify' && identified)
        return show(idOf(identified),pending.alias,identified[3] || '');
    if (pending?.stage==='identify' && /^(su id |id |<@|\d)|<@|\d{9}/i.test(question) && !intro.test(q))
        return local('Necesito una sola mención o un ID de Discord válido. Vuelve a preguntarme por el nombre.');
    if (pending?.stage==='choice') {
        if (pending.figure && /^(?:la|el) (?:cantante|artista|futbolista|escritor|filosofo)$/.test(q.replace(/^[a-z]+ (la|el) /,'$1 ')))
            return celebrity(lookup(norm(pending.figure))[0]);
        if (q==='si' && pending.id && !pending.figure) return show(pending.id);
        if (q==='si' && pending.figure) {
            remember(pending);
            return local('¿'+pending.figure+' o la persona del servidor? Responde con el nombre completo o «de aquí».');
        }
        if (/^(?:la |el )?(?:cantante|artista|famosa|famoso|persona publica|primera|primero|1|si)$/.test(q) || q===norm(pending.figure || '-')) {
            if (pending.figure) return celebrity(lookup(norm(pending.figure))[0]);
        }
        if (identified) return show(idOf(identified));
        if (/^(?:(?:el|la) )?(?:del servidor|de aqui|de discord|usuario|usuaria|miembro|segunda|segundo|2|si)$/.test(q)) {
            if (pending.id) return show(pending.id);
            remember({stage:'identify',alias:pending.alias});
            return local(instructions);
        }
    }
    if (pending && ['public','choice','identify'].includes(pending.stage) && /^(?:buscar en wikipedia|busca en wikipedia|wikipedia|buscar en la wikipedia)$/.test(q)) {
        const subject=pending.name || pending.figure || pending.alias;
        if (subject && !/\d/.test(subject)) return search(subject);
        return local('Indica el nombre público que quieres consultar en el modo Wikipedia.');
    }
    if (pending?.stage==='public' && /^(?:cuentame mas|dime mas|mas informacion|y que mas|mas|sigue|continua)$/.test(q)) {
        remember(pending);
        return {kind:'biblioteca',text:'Puedo ampliar la información de '+pending.name+' si me dices «buscar en Wikipedia». Solo consultaré su nombre público.'};
    }
    if (pending?.stage==='public' && /^(?:de donde es|que hace|a que se dedica|quien era|que profesion tiene|por que es famos[oa])$/.test(q)) {
        const f=lookup(norm(pending.name))[0];
        remember(pending);
        return {kind:'biblioteca',text:f.name+' · '+f.role+'. '+f.detail};
    }
    const match=q.match(intro);
    if (!match) {
        if (pending?.stage==='identify' && lookup(q).length===1) return celebrity(lookup(q)[0]);
        if (pending?.stage==='identify' && /^(?:si|es de aqui|es del servidor|es alguien de aqui|de aqui|del servidor)$/.test(q)) {
            remember(pending);
            return local(instructions);
        }
        return null;
    }
    let name=match[1].replace(/ (?:porfa|plis|por favor)$/,'');
    if (/^(?:el |la )?(?:dueno|propietario|owner|creador|administrador|admin|bot|autor|fundador|moderador|mejor|presidente|primero|ultimo|mas|que|de|mi|tu|yo|usted|soledad|ella|esa persona)\b/.test(name) || name==='el' || name.split(' ').length>5) return null;
    delete session.serverUserId;
    const byId=name.match(/^(?:id |usuario )?(\d{17,20})$/);
    if (byId && !sensitive(question.replace(byId[1],'')) && /(?:<@!?\d{17,20}>|\bid\s*:?\s*\d{17,20}|\b\d{17,20})[?!\s]*$/i.test(question)) return show(byId[1]);
    if (sensitive(question)) return null;
    if (/[<>@]/.test(question)) return local('Usa una sola mención de Discord o el nombre sin @.');
    const explicitLocal=/ (?:de aqui|del server|del servidor|de discord|de este servidor)$/.test(name);
    const explicitPublic=/^(?:el |la )?(cantante|artista|futbolista|escritor|filosofo) /.test(name) || / (?:la cantante|el cantante|la artista)$/.test(name);
    name=name.replace(/ (?:de aqui|del server|del servidor|de discord|de este servidor|la cantante|el cantante|la artista)$/,'').replace(/^(?:el |la )?(?:cantante|artista|futbolista|escritor|filosofo) /,'');
    if (!shortName(name)) return null;
    const figures=explicitLocal ? [] : lookup(name);
    const figure=figures.length===1 ? figures[0] : null;
    if (explicitPublic && figure) return celebrity(figure);
    const original=question.trim().replace(/[?!¿¡.,]+$/g,'').split(/\s+/).slice(-name.split(' ').length).join(' ');
    const alias=norm(original)===name && shortName(original) ? original : name;
    // La caché permite proponer coincidencias. show() verifica la pertenencia
    // con Discord antes de leer la ficha, incluso si el alias sigue guardado.
    const exact=new Set(records.filter(r=>norm(r.alias)===name).map(r=>r.id));
    const near=new Set(records.filter(r=>closeName(name,norm(r.alias))).map(r=>r.id));
    for (const member of guild.members.cache.values()) {
        const variants=names(member);
        if (variants.includes(name)) exact.add(member.id);
        else if (variants.some(n => (name.length >= 3 && n.startsWith(name) && /^[^\p{L}\p{N}_]/u.test(n.slice(name.length))) || (name.length>=5 && closeName(name,n)))) near.add(member.id);
    }
    const candidates=exact.size ? exact : near;
    if (candidates.size>1) {
        remember({stage:'choice',alias,figure:figure?.name});
        return local('Hay varias coincidencias. Menciona la cuenta exacta o escribe su ID.'+(figure?' Si hablas de '+figure.name+', escribe su nombre completo o «la artista».':''));
    }
    const id=[...candidates][0];
    if (figure && !id && (name===norm(figure.name) || state.paused)) return celebrity(figure);
    if (figure || (id && !exact.size)) {
        remember({stage:'choice',alias,id,figure:figure?.name});
        const target=id ? guild.members.cache.get(id) : null;
        const which=target ? account(target)+' de este servidor' : 'alguien de aquí';
        return local(figure?'¿Te refieres a **'+figure.name+'**, '+figure.role+', o a '+which+'?':'¿Quisiste decir **'+which+'**? Confirma con «sí» o menciona la cuenta correcta.');
    }
    if (id) return show(id);
    if (!explicitLocal && state.lessons?.some(l=>l.key===q)) return null;
    if (explicitPublic || /^(?:hablame de|cuentame sobre) /.test(q) && !explicitLocal) return null;

    if (!writable) return local('No pude identificar esa persona. La memoria está pausada o inaccesible.');
    remember({stage:'identify',alias});
    return local('No sé a quién te refieres con **'+safe(alias)+'**. ¿Es alguien de aquí? '+instructions+' Si es una figura pública, dime «buscar en Wikipedia» o su nombre completo. '+stop);
}
module.exports={people};
