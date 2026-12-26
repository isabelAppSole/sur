const {
    SlashCommandBuilder,
    EmbedBuilder,
    AttachmentBuilder,
    PermissionFlagsBits,
} = require('discord.js');

const OWNER_ID = '738425516155076629';

module.exports = {
    data: new SlashCommandBuilder()
        .setName('svalerta')
        .setDescription('📢 Envía una alerta a todos los servidores donde está el bot [Solo dueño]')
        .addStringOption(o =>
            o.setName('titulo')
                .setDescription('Título del mensaje')
                .setRequired(true)
                .setMaxLength(256))
        .addStringOption(o =>
            o.setName('mensaje')
                .setDescription('Contenido del mensaje')
                .setRequired(true)
                .setMaxLength(2000))
        .addStringOption(o =>
            o.setName('color')
                .setDescription('Color HEX del embed (ej: #FF5733). Por defecto: #FF69B4')
                .setRequired(false))
        .addAttachmentOption(o =>
            o.setName('imagen')
                .setDescription('Imagen para adjuntar al embed (desde tu galería)')
                .setRequired(false)),

    async execute(interaction) {
        if (interaction.user.id !== OWNER_ID) {
            return interaction.reply({
                content: '❌ Solo el dueño del bot puede usar este comando.',
                flags: 64
            });
        }

        await interaction.deferReply({ flags: 64 });

        const titulo    = interaction.options.getString('titulo');
        const mensaje   = interaction.options.getString('mensaje');
        const colorInput = interaction.options.getString('color') || '#FF69B4';
        const imagen    = interaction.options.getAttachment('imagen');

        const colorRegex = /^#[0-9A-Fa-f]{6}$/;
        const color = colorRegex.test(colorInput) ? colorInput : '#FF69B4';

        const guilds = [...interaction.client.guilds.cache.values()];
        let enviados = 0;
        let fallidos = 0;

        const statusMsg = await interaction.editReply({
            content: `⏳ Enviando alerta a **${guilds.length}** servidores...`
        });

        for (const guild of guilds) {
            try {
                const canal =
                    guild.systemChannel ||
                    guild.channels.cache.find(ch =>
                        ch.type === 0 &&
                        ['general', 'chat', 'inicio', 'lobby', 'principal', 'anuncio', 'announcement', 'bienvenida', 'welcome'].some(n =>
                            ch.name.toLowerCase().includes(n)
                        ) &&
                        ch.permissionsFor(guild.members.me)?.has([
                            PermissionFlagsBits.SendMessages,
                            PermissionFlagsBits.EmbedLinks
                        ])
                    ) ||
                    guild.channels.cache.find(ch =>
                        ch.type === 0 &&
                        ch.permissionsFor(guild.members.me)?.has([
                            PermissionFlagsBits.SendMessages,
                            PermissionFlagsBits.EmbedLinks
                        ])
                    );

                if (!canal) { fallidos++; continue; }

                const embed = new EmbedBuilder()
                    .setColor(color)
                    .setTitle(`📢 ${titulo}`)
                    .setDescription(mensaje)
                    .setFooter({
                        text: `Soledad ❣ • Alerta global`,
                        iconURL: interaction.client.user.displayAvatarURL()
                    })
                    .setTimestamp();

                const payload = { embeds: [embed] };

                if (imagen) {
                    const file = new AttachmentBuilder(imagen.url, { name: imagen.name });
                    embed.setImage(`attachment://${imagen.name}`);
                    payload.files = [file];
                }

                await canal.send(payload);
                enviados++;

            } catch (_) {
                fallidos++;
            }
        }

        const resumen = new EmbedBuilder()
            .setColor(enviados > 0 ? '#57F287' : '#ED4245')
            .setTitle('📊 Resultado de la alerta global')
            .addFields(
                { name: '✅ Enviados',   value: `${enviados}`,           inline: true },
                { name: '❌ Fallidos',   value: `${fallidos}`,           inline: true },
                { name: '🌐 Total',      value: `${guilds.length}`,      inline: true }
            )
            .setTimestamp();

        await interaction.editReply({ content: '', embeds: [resumen] });
    }
};
