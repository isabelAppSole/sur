const { Client } = require('pg');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');

function databaseMessage(error) {
    switch (error?.code) {
        case '3F000':
        case '42501': return 'PostgreSQL denegó permisos. Revisa la base de datos y el rol propietario en Neon.';
        case '28P01':
        case '28000': return 'PostgreSQL rechazó el usuario o la contraseña. Actualiza DATABASE_URL en Entorno.';
        case '3D000': return 'No existe la base seleccionada. Vuelve a copiar la conexión desde Neon.';
        case 'ECONNREFUSED':
        case 'ETIMEDOUT':
        case 'ENOTFOUND': return 'No se pudo conectar a PostgreSQL. Revisa la red y DATABASE_URL.';
        default: return 'No se pudo leer o preparar la memoria. Comprueba el almacenamiento en el alojamiento.';
    }
}

// Las conexiones agrupadas no conservan un SET search_path entre transacciones.
// Si una base nueva permite crear esquemas pero no tablas en public, usamos
// el esquema del rol únicamente cuando es la primera ruta por defecto.
async function installSchema(db) {
    const sql = await readFile(join(__dirname,'schema.sql'),'utf8');
    await db.query('BEGIN');
    try {
        const { rows:[access] } = await db.query(`SELECT
            has_schema_privilege(current_schema(), 'CREATE') AS writable,
            has_database_privilege(current_database(), 'CREATE') AS can_create,
            current_setting('search_path') AS path,
            NOT EXISTS (
                SELECT 1 FROM pg_catalog.pg_class c
                JOIN pg_catalog.pg_namespace n ON c.relnamespace=n.oid
                WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'
                    AND c.relkind IN ('r','p','v','m','f')
            ) AS empty`);
        if (!access.writable && access.can_create && access.empty && access.path === '"$user", public') {
            await db.query('CREATE SCHEMA IF NOT EXISTS AUTHORIZATION CURRENT_USER');
            const { rows:[role] } = await db.query('SELECT current_schema() = current_user AS selected');
            if (!role.selected) throw Object.assign(new Error('Esquema no disponible'), {code:'3F000'});
        }
        await db.query(sql);
        await db.query('COMMIT');
    } catch (error) {
        await db.query('ROLLBACK').catch(()=>{});
        throw error;
    }
}

async function prepareDatabase() {
    if (!process.env.DATABASE_URL) {
        console.warn('Sin DATABASE_URL. Nexus usará disco local. Economía y moderación requieren PostgreSQL.');
        return;
    }
    let db;
    try {
        db = new Client({connectionString:process.env.DATABASE_URL, connectionTimeoutMillis:5000, query_timeout:8000});
        db.on('error',()=>console.warn('PostgreSQL · Se interrumpió la conexión de inicio.'));
        await db.connect();
        await installSchema(db);
        console.log('✅ Base de datos inicializada correctamente.');
    } catch (err) {
        console.warn(databaseMessage(err),'Algunos comandos pueden estar limitados.');
    } finally {
        if (db) await db.end().catch(()=>{});
    }
}
module.exports = { prepareDatabase, installSchema, databaseMessage };
