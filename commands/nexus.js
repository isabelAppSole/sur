const neural = require('../utils/assistant/neural');
const { SlashCommandBuilder, ChannelType, PermissionFlagsBits, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { InputError, store, norm } = require('../utils/assistant/store');
const { engine } = require('../utils/assistant/engine');
const { profiles, tones, lengths, settings, renderProfile } = require('../utils/nexus/preferences');
const { diagnostics, verification } = require('../utils/nexus/platform');
const { applySettings } = require('../utils/nexus/panel');
const { enabled } = require('../utils/ai');
const { databaseMessage } = require('../utils/postgres');

const named = (o,name,description) => o.setName(name).setDescription(description);
const choices = items => Object.keys(items).map(value=>({name:value[0].toUpperCase()+value.slice(1),value}));
const style = s => s.addStringOption(o=>named(o,'tono','Personalidad de Soledad').addChoices(...choices(tones)))
    .addStringOption(o=>named(o,'extension','Longitud preferida').addChoices(...choices(lengths)));
const question = o=>named(o,'pregunta','Pregunta exacta que quieres recordar').setRequired(true).setMaxLength(180);
const data = new SlashCommandBuilder().setName('nexus').setDescription('Soledad Nexus · perfil, voz y administración')
    .addSubcommand(s=>named(s,'inicio','Conoce las herramientas de Nexus'))
    .addSubcommand(s=>style(named(s,'perfil','Activa o ajusta tus preferencias en este servidor')
        .addBooleanOption(o=>named(o,'aceptar','Acepto guardar apodo, preferencias, valoraciones y correcciones hasta borrarlos'))
        .addStringOption(o=>named(o,'apodo','Cómo llamarte en las respuestas privadas').setMaxLength(24))))
    .addSubcommand(s=>named(s,'datos','Consulta tus preferencias y correcciones personales'))
    .addSubcommand(s=>named(s,'privacidad','Qué usa Nexus y cómo gestionar tus datos'))
    .addSubcommand(s=>named(s,'corregir','Guarda una respuesta personal para futuras preguntas privadas')
        .addStringOption(question).addStringOption(o=>named(o,'respuesta','Respuesta privada, sin enlaces ni credenciales').setMaxLength(1000).setRequired(true)))
    .addSubcommand(s=>named(s,'quitar','Elimina una de tus correcciones').addStringOption(question))
    .addSubcommand(s=>named(s,'olvidar','Borra perfil personal y conversaciones temporales de este servidor')
        .addBooleanOption(o=>named(o,'confirmar','Confirmo la eliminación de mis datos de Nexus en este servidor').setRequired(true)))
    .addSubcommand(s=>named(s,'leer','Convierte un texto en un audio privado, sin enviarlo a Groq')
        .addStringOption(o=>named(o,'texto','Qué quieres que lea').setRequired(true).setMaxLength(700)))
    .addSubcommand(s=>named(s,'audio','Habla por nota de voz y recibe una respuesta privada')
        .addAttachmentOption(o=>named(o,'audio','Tu nota de voz, máximo 6 MiB y 90 segundos').setRequired(true))
        .addBooleanOption(o=>named(o,'aceptar','Acepto enviar mi grabación y consulta a Groq para transcribir y contestar').setRequired(true)))
    .addSubcommand(s=>named(s,'hablar','Un turno de voz en tu canal. Soledad responde en voz alta.')
        .addBooleanOption(o=>named(o,'aceptar','Acepto enviar hasta 20 s de mi voz a Groq y que se escuche la respuesta en el canal').setRequired(true)))
    .addSubcommand(s=>named(s,'detener','Finalizar el turno de voz'))
    .addSubcommand(s=>named(s,'estado','Consulta verificación, funciones y accesos efectivos'))
    .addSubcommand(s=>named(s,'panel','Abre el panel web de este servidor'))
    .addSubcommand(s=>style(named(s,'configurar','Ajusta los valores del servidor directamente desde Discord'))
        .addBooleanOption(o=>named(o,'acciones','Permitir acciones con confirmación'))
        .addBooleanOption(o=>named(o,'voz','Permitir voz y lectura'))
        .addBooleanOption(o=>named(o,'nube','Permitir Groq en el chat y la voz de Nexus')))
    .addSubcommand(s=>named(s,'seguridad','Alertas privadas por acoso, estafas y coordinación sospechosa')
        .addStringOption(o=>named(o,'accion','Gestionar las alertas').setRequired(true).addChoices(
            {name:'Activar',value:'activar'},{name:'Desactivar',value:'desactivar'}))
        .addChannelOption(o=>named(o,'canal','Canal privado para el equipo de moderación').addChannelTypes(ChannelType.GuildText)));

const intro = '**✦ Soledad Nexus**\n' +
    '`/ia` · Pregunta en público o en privado. Elige Local para trabajar sin Groq.\n' +
    '`/nexus perfil` · Activa tus preferencias. `/nexus datos` permite revisarlas.\n' +
    '`/nexus leer` · Lee en voz alta un texto para ti. `/nexus audio` responde a una nota y `/nexus hablar` abre un turno en voz.\n' +
    'Prueba «pon modo lento 15 segundos» o «crea una encuesta ¿Cuándo jugamos? | Hoy | Mañana» con `/ia`. Verás la acción antes de confirmarla.\n' +
    'Administración · `/nexus panel`, `/nexus configurar`, `/nexus seguridad`, `/memoria` y `/aqui`.';

async function respond(i) {
    const action = i.options.getSubcommand(), guild = i.guildId, user = i.user.id;
    const str = k => i.options.getString(k), bool = k => i.options.getBoolean(k);
    if (!guild) throw new InputError('Abre este comando en tu servidor.');
    if (['panel','seguridad','configurar'].includes(action) && !i.memberPermissions?.has(PermissionFlagsBits.ManageGuild))
        throw new InputError('Necesitas Administrar servidor.');
    if (action === 'inicio') return intro;
    if (action === 'privacidad') {
        const link = i.client.application?.privacyPolicyURL || process.env.NEXUS_PRIVACY_URL;
        return '**Privacidad de Nexus**\nEl contexto temporal caduca a los 30 minutos de inactividad. Los perfiles son opcionales y se separan por servidor. Puedes verlos con `/nexus datos` y borrarlos con `/nexus olvidar`. Las lecciones de `/memoria` son compartidas.\n' +
            'Privado limita quién ve la respuesta en Discord. Local evita enviar tu consulta a Groq. Si eliges la nube se pueden enviar tu pregunta, el contexto reciente del modelo y el adjunto a Groq. Wikipedia recibe el tema que le pidas buscar.\n' +
            'La voz requiere aceptación para transcribir con Groq. La lectura es local. Nexus no entrena modelos con tus mensajes. Las alertas no copian el texto y pueden incluir un enlace al mensaje.\n' +
            (link && /^https:\/\/[^\s<>]+$/.test(link) ? 'Política de la aplicación · <' + link + '>' : 'Para otros datos de la aplicación consulta al equipo de soporte en `/web`.');
    }
    if (action === 'panel') {
        if (!i.client.nexusPanel) throw new InputError('Falta configurar NEXUS_PANEL_URL en el alojamiento. Puedes usar `/nexus configurar` aquí mismo.');
        const url = i.client.nexusPanel.enter(i);
        return { content:'Acceso personal de un solo uso. Ábrelo en dos minutos y no compartas el enlace. La sesión dura 15 minutos.',
            components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel('Abrir Nexus').setStyle(ButtonStyle.Link).setURL(url))] };
    }
    if (action === 'seguridad') return require('../utils/nexus/guardian').configure(i);
    if (action === 'detener') return require('../utils/nexus/voice').stop(i);
    if (action === 'leer') return require('../utils/nexus/voice').readAloud(i,str('texto'));
    if (['audio','hablar'].includes(action)) {
        if (!bool('aceptar')) return 'Turno cancelado. No se procesó audio.';
        const voice = require('../utils/nexus/voice');
        return action === 'hablar' ? voice.live(i) : voice.note(i);
    }
    if (action === 'olvidar') {
        if (!bool('confirmar')) return 'Cancelado. Tus datos se conservan.';
        require('../utils/nexus/voice').shutdown(guild,user);
        await profiles.erase(guild,user);
        engine.clearUser(guild,user);
        return 'Eliminé tu perfil personal de Nexus y tu contexto en este servidor. Los mensajes en Discord y las lecciones compartidas siguen ahí.';
    }
    if (action === 'datos') {
        const profile = await profiles.read(guild,user);
        const result = { content:renderProfile(profile) };
        if (profile?.lessons.length) result.files = [{ name:'mis-correcciones.json', attachment:Buffer.from(JSON.stringify(
            profile.lessons.map(({q,a})=>({pregunta:q,respuesta:a})),null,2)) }];
        return result;
    }
    if (action === 'quitar') {
        const result = await profiles.modify(guild,user,p=>{
            const index = p.lessons.findIndex(item=>item.key===norm(str('pregunta')));
            if (index < 0) throw new InputError('No encontré esa pregunta. Consulta `/nexus datos`.');
            p.lessons.splice(index,1);
            return 'Corrección eliminada.';
        });
        engine.clearUser(guild,user);
        return result;
    }
    let state;
    try { state = await store.get(guild); }
    catch (err) {
        const reason = err instanceof InputError ? err.message : databaseMessage(err);
        if (action !== 'estado') throw new InputError(reason);
        return ['**Nexus · Solo texto local**', store.storage + ' · ' + reason,
            'Lectura · ' + require('../utils/nexus/astra').status(i.user.id),
            'Modelo neuronal local · ' + neural.status(),
            'El chat conserva cálculos y ayuda local. La nube queda pausada hasta poder leer los ajustes.',
            'Prueba `/ia pregunta:2+2 modo:Local`.'].join('\n');
    }
    const cfg = settings(state);
    if (action === 'estado') {
        return ['**Soledad Nexus** · ' + await verification(i.client), diagnostics(i.client),
            'Datos · ' + store.storage + ' · Memoria ' + (state.paused ? 'pausada' : 'activa'),
            'Lectura · ' + require('../utils/nexus/astra').status(i.user.id),
            'Modelo neuronal local · ' + neural.status(),
            'Tono · ' + cfg.tone + ' · Extensión · ' + cfg.length,
            'Groq · ' + (!cfg.cloud ? 'desactivado en el servidor' : process.env.IA_LOCAL_ONLY === 'true'
                ? 'desactivado por IA_LOCAL_ONLY' : enabled() ? 'clave configurada · prueba /ia en modo Estudio'
                    : 'falta GROQ_API_KEY en Entorno'),
            'Acciones · ' + (cfg.actions ? 'sí' : 'no') + ' · Voz · ' + (cfg.voice ? 'sí' : 'no'),
            'Panel · ' + (i.client.nexusPanel ? 'disponible' : 'sin configurar') + ' · Alertas · ' + (state.guard ? 'activadas' : 'desactivadas')].join('\n');
    }
    if (action === 'configurar') {
        const next = {tone:str('tono') ?? cfg.tone, length:str('extension') ?? cfg.length,
            actions:bool('acciones') ?? cfg.actions, voice:bool('voz') ?? cfg.voice, cloud:bool('nube') ?? cfg.cloud};
        if (JSON.stringify(next) === JSON.stringify(cfg)) return 'Sin cambios. Usa `/nexus estado` para consultar la configuración.';
        await applySettings(guild,next,store,cfg);
        return 'Actualicé Nexus para este servidor y reinicié el contexto temporal. Consulta `/nexus estado`.';
    }
    if (state.paused) throw new InputError('La memoria está pausada en este servidor.');
    if (action === 'perfil') {
        if (bool('aceptar') === false) return 'No se guardó ningún cambio. Para borrar un perfil previo usa `/nexus olvidar`.';
        const result = await profiles.set(guild,user,{consent:bool('aceptar'),alias:str('apodo'),tone:str('tono'),length:str('extension')});
        engine.clearUser(guild,user);
        return result;
    }
    if (action === 'corregir') return profiles.correct(guild,user,str('pregunta'),str('respuesta'));
    throw new InputError('Consulta `/nexus inicio`.');
}
async function execute(i) {
    await i.deferReply({flags:64});
    try {
        const response = await respond(i);
        return await i.editReply({...(typeof response === 'string' ? {content:response} : response), allowedMentions:{parse:[]}});
    } catch (err) {
        return i.editReply({content:err instanceof InputError ? err.message : 'No pude completar la solicitud. Revisa los permisos y `/nexus estado`.'});
    }
}
module.exports = {data, guildOnly:true, execute, respond};
