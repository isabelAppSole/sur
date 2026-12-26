const { REST, Routes, ApplicationFlagsBitField, GatewayIntentBits: G, PermissionsBitField, UserFlagsBitField } = require('discord.js');

const optional = [
    ['GuildMembers', 'GatewayGuildMembers', 'Miembros'],
    ['MessageContent', 'GatewayMessageContent', 'Contenido'],
    ['GuildPresences', 'GatewayPresence', 'Presencias'],
];

function selectIntents(flags, disabled = process.env.NEXUS_DISABLE_INTENTS || '') {
    const granted = new ApplicationFlagsBitField(flags ?? 0);
    const off = disabled.toLowerCase().split(/[,\s]+/);
    const intents = [G.Guilds, G.GuildMessages, G.GuildEmojisAndStickers, G.GuildVoiceStates];
    for (const [name, flag] of optional) {
        if (!off.includes(name.toLowerCase()) && granted.any([flag, flag + 'Limited'])) intents.push(G[name]);
    }
    return intents;
}

async function startupIntents(token, api = new REST({version:'10', timeout:8000, retries:1}).setToken(token)) {
    try {
        const app = await api.get(Routes.currentApplication());
        return selectIntents(app.flags);
    } catch {
        console.warn('Discord · No se pudieron comprobar los intents. Inicio básico sin accesos privilegiados.');
        return selectIntents(0);
    }
}

function diagnostics(client) {
    return optional.map(([name, , label]) => label + (client.options.intents.has(G[name]) ? ' ✓' : ' —')).join(' · ');
}

async function verification(client) {
    try {
        const bot = await client.users.fetch(client.user.id, { force: true });
        if (bot.flags == null) return 'Estado no disponible';
        return bot.flags.has(UserFlagsBitField.Flags.VerifiedBot)
            ? '✅ Bot verificado por Discord' : 'Discord no indica la insignia de bot verificado';
    } catch { return 'No se pudo consultar la insignia de Discord.'; }
}

function invite(id) {
    if (!/^\d{1,22}$/.test(id)) throw new Error('Falta un CLIENT_ID válido');
    const permissions = new PermissionsBitField(['ViewChannel', 'SendMessages', 'SendMessagesInThreads',
        'EmbedLinks', 'AttachFiles', 'ReadMessageHistory', 'AddReactions', 'UseExternalEmojis']);
    const query = new URLSearchParams({ client_id: id, scope: 'bot applications.commands', permissions: permissions.bitfield.toString() });
    return 'https://discord.com/oauth2/authorize?' + query;
}

module.exports = { selectIntents, startupIntents, diagnostics, verification, invite };
