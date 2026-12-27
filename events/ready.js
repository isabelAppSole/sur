const { Events, REST, Routes } = require('discord.js');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const StatusManager = require('../utils/statusManager');
const { ensureAutoModRulesAllGuilds } = require('../utils/autoModSetup');

module.exports = {
    name: Events.ClientReady,
    once: true,
    async execute(client) {
        console.log(`🚀 ¡Bot iniciado como ${client.user.tag}!`);
        
        try { require('../utils/nexus/panel').startPanel(client); }
        catch { console.warn('Panel Nexus desactivado. Revisa NEXUS_PANEL_URL.'); }

        // Inicializar el sistema de estado dinámico
        client.statusManager = new StatusManager(client);
        client.statusManager.initialize();

        // Registrar comandos slash globalmente
        const commands = [];
        const commandsPath = path.join(__dirname, '..', 'commands');
        const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

        for (const file of commandFiles) {
            const filePath = path.join(commandsPath, file);
            const command = require(filePath);
            if ('data' in command && 'execute' in command && !command.guildOnly) {
                // Registrar comando principal
                commands.push(command.data.toJSON());
                
                // Si tiene un alias, registrarlo como un comando independiente
                if (command.alias) {
                    const aliasData = JSON.parse(JSON.stringify(command.data.toJSON()));
                    aliasData.name = command.alias;
                    commands.push(aliasData);
                }
            }
        }

        const rest = new REST({ version: '10' }).setToken(config.token);

        try {
            console.log(`🔄 Registrando ${commands.length} comandos slash globalmente (limpiando comandos viejos)...`);

            // Obtener los comandos existentes para conservar los Entry Point (tipo 4) que Discord no permite eliminar
            const existingCommands = await rest.get(Routes.applicationCommands(client.user.id));
            const entryPoints = existingCommands.filter(cmd => cmd.type === 4);
            const finalCommands = [...commands, ...entryPoints];

            // PUT reemplaza TODOS los comandos globales de una vez, eliminando los que ya no existen
            const registeredCommands = await rest.put(
                Routes.applicationCommands(client.user.id),
                { body: finalCommands },
            );

            // Guardar IDs para menciones clicables </cmd:id>
            client.commandIds = new Map(registeredCommands.map(cmd => [cmd.name, cmd.id]));

            console.log(`✅ Registro global completado! ${commands.length} comandos activos.`);

        } catch (error) {
            console.error('❌ Error general de registro:', error);
        }

        // Registrar Guardian directamente en el servidor del canal de seguridad.
        try {
            const channel = await client.channels.fetch('1586866983448608969');
            const guardian = client.commands.get('guardianblacklist');
            if (!channel?.guild || !guardian) throw new Error('Canal o comando Guardian no disponible');
            const existing = await channel.guild.commands.fetch();
            const current = existing.find(c => c.name === guardian.data.name && c.type === 1);
            if (current) await current.edit(guardian.data.toJSON());
            else await channel.guild.commands.create(guardian.data.toJSON());
            console.log('Guardian: comando registrado en servidor de seguridad');
        } catch (error) {
            console.error('Guardian: error de registro local:', error.message);
        }

        const { registerGuild } = require('../utils/assistant/register');
        await Promise.allSettled(client.guilds.cache.map(guild => registerGuild(guild)));

        // Asegurar reglas nativas de AutoMod en todos los servidores (badge de AutoMod)
        ensureAutoModRulesAllGuilds(client).catch(err =>
            console.error('❌ Error sincronizando AutoMod:', err)
        );

        // ── CARGAR EMOJIS DE TODOS LOS SERVIDORES ───────────────────────────
        // Se hace en segundo plano para no bloquear el arranque del bot
        (async () => {
            console.log(`🎨 Cargando emojis de ${client.guilds.cache.size} servidores...`);
            let total = 0;
            const guilds = [...client.guilds.cache.values()];

            // Lotes de 10 para no saturar la API
            for (let i = 0; i < guilds.length; i += 10) {
                const lote = guilds.slice(i, i + 10);
                await Promise.allSettled(
                    lote.map(async guild => {
                        try {
                            const emojis = await guild.emojis.fetch();
                            total += emojis.size;
                        } catch (_) {}
                    })
                );
            }
            console.log(`✅ ${total} emojis cargados en caché desde ${client.guilds.cache.size} servidores.`);
        })();
        // ────────────────────────────────────────────────────────────────────

        console.log(`📊 Bot conectado a ${client.guilds.cache.size} servidores`);
        console.log(`👥 Sirviendo a ${client.users.cache.size} usuarios`);
        
        // Verificar permisos en el servidor
        if (client.guilds.cache.size > 0) {
            const guild = client.guilds.cache.first();
            const botMember = guild.members.me;
            console.log(`🔍 Permisos del bot en ${guild.name}:`);
            console.log(`   - Enviar mensajes: ${botMember.permissions.has('SendMessages')}`);
            console.log(`   - Usar comandos slash: ${botMember.permissions.has('UseApplicationCommands')}`);
            console.log(`   - Embeds: ${botMember.permissions.has('EmbedLinks')}`);
        }
    },
};
