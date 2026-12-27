// Cargar variables de entorno desde .env (necesario fuera de Replit)
require('dotenv').config();

const { Client, Collection } = require("discord.js");
const fs = require("fs");
const path = require("path");
const config = require("./config");
const { prepareDatabase } = require('./utils/postgres');
const { startupIntents } = require('./utils/nexus/platform');
async function start() {
    console.log('Voz ·',require('./utils/nexus/astra').status());
    const [intents] = await Promise.all([startupIntents(config.token), prepareDatabase()]);
    const { store } = require('./utils/assistant/store');
    await store.ensure().then(() => console.log('Nexus · Memoria en ' + store.storage))
        .catch(() => console.warn('Nexus · Memoria inaccesible. Consulta /nexus estado. El chat local sigue disponible.'));
    const client = new Client({ intents });
    client.commands = new Collection();

    const commandsPath = path.join(__dirname, "commands");
    const commandFiles = fs.readdirSync(commandsPath).filter(f => f.endsWith(".js"));

    for (const file of commandFiles) {
        const command = require(path.join(commandsPath, file));
        if ("data" in command && "execute" in command) {
            client.commands.set(command.data.name, command);
            console.log(`✅ Comando cargado: ${command.data.name}`);
        } else {
            console.log(`⚠️ El comando en ${file} no tiene la estructura requerida.`);
        }
    }

    const eventsPath = path.join(__dirname, "events");
    const eventFiles = fs.readdirSync(eventsPath).filter(f => f.endsWith(".js"));

    for (const file of eventFiles) {
        const event = require(path.join(eventsPath, file));
        if (event.once) {
            client.once(event.name, (...args) => {
                console.log(`🔥 Evento ejecutado (once): ${event.name}`);
                event.execute(...args);
            });
        } else {
            client.on(event.name, (...args) => {
                console.log(`🔥 Evento ejecutado: ${event.name}`);
                event.execute(...args);
            });
        }
        console.log(`✅ Evento cargado: ${event.name}`);
    }
    await client.login(config.token);
}
process.on('unhandledRejection', e => console.error('Error no manejado', e?.code || e?.name || 'desconocido'));
start().catch(err => {
    const missing = err.code === 'MODULE_NOT_FOUND' && err.message?.match(/^Cannot find module '([a-zA-Z0-9_@./-]+)'/);
    if (missing) console.error('Falta el módulo', missing[1], '· Ejecuta npm ci --include=optional e inicia otra vez.');
    else console.error('Error de inicio de Soledad', err.code || err.name);
    process.exitCode = 1;
});
