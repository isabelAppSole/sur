// Cargar variables de entorno desde .env (necesario fuera de Replit)
require('dotenv').config();

const { Client, Collection } = require("discord.js");
const fs = require("fs");
const path = require("path");
const config = require("./config");
const { Client: PgClient } = require("pg");

async function initDatabase() {
    const db = new PgClient({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS economy (
                user_id VARCHAR(30) PRIMARY KEY,
                balance INTEGER NOT NULL DEFAULT 0,
                last_daily TIMESTAMP,
                last_work TIMESTAMP,
                bio TEXT,
                premium_until TIMESTAMP
            )
        `);
        await db.query(`ALTER TABLE economy ADD COLUMN IF NOT EXISTS bio TEXT`);
        await db.query(`ALTER TABLE economy ADD COLUMN IF NOT EXISTS premium_until TIMESTAMP`);
        await db.query(`ALTER TABLE economy ADD COLUMN IF NOT EXISTS last_work TIMESTAMP`);
        await db.query(`ALTER TABLE economy ADD COLUMN IF NOT EXISTS solecoins_diamante INTEGER DEFAULT 0`);
        await db.query(`ALTER TABLE economy ADD COLUMN IF NOT EXISTS solecoins_ultra INTEGER DEFAULT 0`);
        await db.query(`ALTER TABLE economy ADD COLUMN IF NOT EXISTS last_horoscopo DATE`);
        await db.query(`
            INSERT INTO economy (user_id, balance, solecoins_diamante, solecoins_ultra)
            VALUES ('738425516155076629', 2147483647, 2147483647, 2147483647)
            ON CONFLICT (user_id) DO UPDATE SET
                balance = 2147483647,
                solecoins_diamante = 2147483647,
                solecoins_ultra = 2147483647
        `);
        await db.query(`
            CREATE TABLE IF NOT EXISTS server_ads (
                id SERIAL PRIMARY KEY,
                user_id VARCHAR(30) NOT NULL,
                server_name VARCHAR(100),
                description TEXT,
                invite_url TEXT NOT NULL,
                expires_at TIMESTAMP,
                created_at TIMESTAMP DEFAULT NOW()
            )
        `);
        await db.query(`
            CREATE TABLE IF NOT EXISTS guild_settings (
                guild_id VARCHAR(30) PRIMARY KEY,
                language VARCHAR(10) NOT NULL DEFAULT 'es',
                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            )
        `);
        console.log("✅ Base de datos inicializada correctamente.");
    } catch (err) {
        console.error("❌ Error al inicializar la base de datos:", err.message);
    } finally {
        await db.end();
    }
}

if (process.env.DATABASE_URL) {
    initDatabase().catch(() => console.warn('No se pudo iniciar PostgreSQL. Revisa DATABASE_URL.'));
} else {
    console.warn('Sin DATABASE_URL. La IA usará almacenamiento local. Otras funciones del bot necesitan PostgreSQL.');
}

const { startupIntents } = require('./utils/nexus/platform');
async function start() {
    const client = new Client({ intents: await startupIntents(config.token) });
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
    console.error('Error de inicio de Soledad', err.code || err.name);
    process.exitCode = 1;
});
