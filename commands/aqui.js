const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { store, InputError } = require('../utils/assistant/store');
const { engine } = require('../utils/assistant/engine');
const { enabled } = require('../utils/ai');

const data = new SlashCommandBuilder().setName('aqui').setDescription('Configura un canal para hablar con Soledad sin usar /ia')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption(o => o.setName('canal').setDescription('Canal de texto. Por defecto, el actual.').addChannelTypes(ChannelType.GuildText))
    .addStringOption(o => o.setName('accion').setDescription('Activar, consultar o desactivar el canal')
        .addChoices(...['activar', 'estado', 'pausar', 'reanudar', 'eliminar'].map(value => ({ name: value, value }))))
    .addStringOption(o => o.setName('modo').setDescription('Solo al activar. Por defecto, local.')
        .addChoices({ name: 'Local', value: 'local' }, { name: 'Automático · permite enviar preguntas a Groq', value: 'auto' }));

async function execute(i) {
    if (!i.guildId || !i.memberPermissions?.has(PermissionFlagsBits.ManageGuild))
        return i.reply({ content: 'Necesitas Administrar servidor.', flags: 64 });
    await i.deferReply({ flags: 64 });
    try {
        const action = i.options.getString('accion') || 'activar';
        const {channel:previous,nexus} = await store.get(i.guildId);
        if (action === 'estado') return i.editReply(previous
            ? '<#' + previous.id + '> · ' + previous.mode + ' · ' + (previous.paused ? 'pausado' : 'activo')
            : 'Todavía no hay un canal de conversación.');
        if (!previous && action !== 'activar') throw new InputError('Primero activa el canal con `/aqui`.');
        let config = previous;
        if (action === 'eliminar') config = null;
        else if (action === 'pausar') config = { ...previous, paused: true };
        else {
            if (i.client?.options?.intents && !i.client.options.intents.has('MessageContent'))
                throw new InputError('Falta el acceso al contenido de mensajes. Puedes usar /ia o mencionarme.');
            const target = action === 'reanudar' ? await i.guild.channels.fetch(previous.id) : i.options.getChannel('canal') || i.channel;
            const mode = action === 'reanudar' ? previous.mode : i.options.getString('modo') || 'local';
            if (mode === 'auto' && (!enabled() || nexus?.cloud === false)) throw new InputError('Groq no está habilitado. Puedes activar el modo local.');
            if (target?.type !== ChannelType.GuildText || target.guildId !== i.guildId ||
                !target.permissionsFor(i.guild.members.me)?.has(['ViewChannel', 'SendMessages']) ||
                !target.permissionsFor(i.member)?.has(['ViewChannel', 'SendMessages']))
                throw new InputError('Elige un canal de texto donde ambos podamos leer y enviar mensajes.');
            config = { id: target.id, paused: false, mode };
            await target.send({ content: '**Soledad ❣ · Canal de conversación**\n' +
                (mode === 'auto' ? 'Los mensajes de este canal y el contexto reciente pueden enviarse a Groq. Evita datos privados.'
                    : 'Responderé a los mensajes de este canal en modo local. Usa `/ia` si necesitas otro modo.') +
                '\nPrueba «¿cómo uso /welcomeset?» o «tira 2d6». Escribe «olvida la conversación» para reiniciar tu chat.',
                allowedMentions: { parse: [] } });
        }
        await store.update(i.guildId, state => { state.channel = config; });
        engine.clearGuild(i.guildId);
        return i.editReply(config ? 'Canal ' + (config.paused ? 'pausado' : 'activo') + ' en <#' + config.id + '> · ' + config.mode : 'Canal de conversación desactivado.');
    } catch (err) { return i.editReply(err instanceof InputError ? err.message : 'No pude cambiar el canal. Revisa los permisos y el almacenamiento.'); }
}
module.exports = { data, guildOnly: true, execute };
