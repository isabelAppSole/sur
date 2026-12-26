// Los comandos por servidor se registran de forma independiente. El catálogo global ya tiene 100 entradas.
async function registerGuild(guild) {
    for (const command of guild.client.commands.values()) {
        if (!command.guildOnly) continue;
        try {
            // Discord actualiza por tipo y nombre, sin eliminar los demás comandos.
            await guild.commands.create(command.data.toJSON());
        } catch (err) {
            console.warn('Registro del comando de servidor', command.data.name, err.code || 'fallido');
        }
    }
}
module.exports = { registerGuild };
