const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const SUPPORT_SERVER = 'https://discord.gg/vF237WtTq6';

const { verification, invite } = require('../utils/nexus/platform');

function formatUptime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const parts = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0) parts.push(`${minutes}m`);
    parts.push(`${seconds}s`);
    return parts.join(' ');
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('infobot')
        .setNameLocalizations({ 'en-US': 'botinfo', 'en-GB': 'botinfo' })
        .setDescription('Muestra información detallada sobre Soledad')
        .setDescriptionLocalizations({ 'en-US': 'Show detailed information about Soledad', 'en-GB': 'Show detailed information about Soledad' }),

    async execute(interaction) {
        await interaction.deferReply();

        const client = interaction.client;
        const bot = client.user;

        const guildCount = client.guilds.cache.size;
        const userCount = client.guilds.cache.reduce((acc, g) => acc + g.memberCount, 0);
        const commandCount = client.commands?.size || 0;
        const uptime = formatUptime(client.uptime);
        const createdAt = Math.floor(bot.createdTimestamp / 1000);
        const ping = client.ws.ping;

        const verifyText = await verification(client);

        const embed = new EmbedBuilder()
            .setColor('#FF69B4')
            .setTitle(`${bot.username} · Información del Bot`)
            .setThumbnail(bot.displayAvatarURL({ dynamic: true, size: 256 }))
            .addFields(
                {
                    name: '🤖 General',
                    value: [
                        `**Nombre:** ${bot.tag}`,
                        `**ID:** \`${bot.id}\``,
                        `**Creado:** <t:${createdAt}:D> (<t:${createdAt}:R>)`,
                        `**Ping:** \`${ping}ms\``,
                        `**Tiempo activo:** \`${uptime}\``,
                    ].join('\n'),
                    inline: false
                },
                {
                    name: '📊 Estadísticas',
                    value: [
                        `**Servidores:** \`${guildCount}\``,
                        `**Usuarios:** \`${userCount.toLocaleString()}\``,
                        `**Comandos:** \`${commandCount}\``,
                    ].join('\n'),
                    inline: true
                },
                {
                    name: '🛠️ Tecnología',
                    value: [
                        `**Librería:** \`discord.js v14\``,
                        `**Node.js:** \`${process.version}\``,
                        `**Memoria:** \`${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1)} MB\``,
                    ].join('\n'),
                    inline: true
                },
                {
                    name: '🏅 Verificación de Discord',
                    value: verifyText,
                    inline: false
                }
            )
            .setFooter({
                text: 'Soledad ❣ · Hecha con amor',
                iconURL: bot.displayAvatarURL()
            })
            .setTimestamp();

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setLabel('🌐 Servidor Oficial')
                .setURL(SUPPORT_SERVER)
                .setStyle(ButtonStyle.Link),
            new ButtonBuilder()
                .setLabel('➕ Invitar a Soledad')
                .setURL(invite(bot.id))
                .setStyle(ButtonStyle.Link)
        );

        await interaction.editReply({ embeds: [embed], components: [row] });
    },
};
