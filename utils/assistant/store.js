const fs = require('node:fs/promises');
const path = require('node:path');

class InputError extends Error {}
const empty = () => ({ channel: null, paused: false, lessons: [] });
const clean = v => String(v ?? '').trim();
const norm = v => clean(v).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function sensitive(value) {
    return /(?:[\w.+-]{1,80}@[\w.-]{1,255}\.\w+|\b(?:gsk_|sk-|gh[pousr]_|AIza)[\w-]{14,}|[\w-]{23,40}\.[\w-]{5,15}\.[\w-]{20,}|(?:postgres(?:ql)?|mongodb(?:\+srv)?):\/\/|\/api\/webhooks\/|-----BEGIN .*PRIVATE KEY|\b(?:password|passwd|contrase[ñn]a|token|clave|secret|api[_ -]?key|discord_token|database_url)\s*[=:]\s*\S+|\b(?:\+?\d[ -]?){9,}\b)/iu.test(String(value).replace(/<[@#][!&]?\d+>/g, ''));
}

function teach(state, question, answer) {
    if (state.paused) throw new InputError('La memoria está pausada. Usa `/memoria reanudar`.');
    const q = clean(question), a = clean(answer), key = norm(q);
    if (!key || q.length > 180 || !a || a.length > 1000 || sensitive(q + '\n' + a) ||
        /@|https?:\/\/|<[#&]|discord\.gg\/|\b(?:contraseña|password|token|secret|api[_ -]?key)\b/i.test(q + '\n' + a)) {
        throw new InputError('Usa una pregunta y una respuesta sin credenciales, datos de contacto, enlaces ni menciones.');
    }
    const old = state.lessons.findIndex(item => item.key === key);
    if (old < 0 && state.lessons.length >= 500) throw new InputError('Hay 500 respuestas. Usa `/memoria quitar` para liberar espacio.');
    const lesson = { key, q, a };
    if (old === -1) state.lessons.push(lesson);
    else state.lessons[old] = lesson;
    return old < 0 ? 'Guardé la respuesta para este servidor.' : 'Actualicé esa respuesta.';
}

// Con DATABASE_URL se usa exclusivamente PostgreSQL. Un fallo de lectura nunca
// autoriza abrir un canal ni sobreescribir la configuración con un estado vacío.
function createStore({ pool, folder = process.env.IA_DATA_DIR || path.join(__dirname, '../../data/ia') } = {}) {
    const cache = new Map(), pending = new Map();
    let ready;
    function ensure() {
        return ready ??= pool.query(`CREATE TABLE IF NOT EXISTS soledad_ia (
            guild_id TEXT PRIMARY KEY, state JSONB NOT NULL, revision BIGINT NOT NULL DEFAULT 1
        )`).catch(error => { ready = null; throw error; });
    }
    function file(id) {
        if (!/^(?:\d{1,22}|p_\d{1,22}_\d{1,22})$/.test(id)) throw new InputError('Identificador incorrecto.');
        return path.join(folder, id + '.json');
    }
    function remember(id, state) {
        if (cache.size >= 1000) cache.delete(cache.keys().next().value);
        cache.set(id, { state, expires: Date.now() + 30000 });
    }
    async function load(id) {
        if (pool) {
            await ensure();
            const { rows } = await pool.query('SELECT state, revision FROM soledad_ia WHERE guild_id = $1', [id]);
            return rows[0] || { state: empty(), revision: 0 };
        }
        try {
            return { state: JSON.parse(await fs.readFile(file(id), 'utf8')) };
        } catch (err) {
            if (err.code !== 'ENOENT') throw err;
            return { state: empty() };
        }
    }
    async function get(id) {
        if (!id) return empty();
        const cached = cache.get(id);
        if (cached?.expires > Date.now()) return cached.state;
        const { state } = await load(id);
        if (cache.get(id) === cached) remember(id, state);
        return cache.get(id)?.state || state;
    }
    async function save(id, change) {
        const { state, revision } = await load(id);
        const response = change(state);
        if (pool) {
            const params = [id, JSON.stringify(state)];
            const result = revision
                ? await pool.query('UPDATE soledad_ia SET state=$2, revision=revision+1 WHERE guild_id=$1 AND revision=$3', [...params, revision])
                : await pool.query('INSERT INTO soledad_ia (guild_id,state) VALUES ($1,$2) ON CONFLICT DO NOTHING', params);
            if (!result.rowCount) {
                cache.delete(id);
                throw new InputError('Otro administrador cambió la memoria. Revisa el estado e inténtalo otra vez.');
            }
        } else {
            const dest = file(id);
            await fs.mkdir(folder, { recursive: true, mode: 0o700 });
            await fs.writeFile(dest + '.tmp', JSON.stringify(state), { mode: 0o600 });
            await fs.rename(dest + '.tmp', dest);
        }
        remember(id, state);
        return response;
    }
    async function serialize(id, work) {
        const job = (pending.get(id) || Promise.resolve()).catch(() => {}).then(work);
        pending.set(id, job);
        try { return await job; }
        finally { if (pending.get(id) === job) pending.delete(id); }
    }
    const update = (id, change) => serialize(id, () => save(id, change));
    function removeProfile(id) {
        if (!/^p_\d{1,22}_\d{1,22}$/.test(id)) throw new InputError('Perfil incorrecto.');
        return serialize(id, async () => {
            if (pool) {
                await ensure();
                await pool.query('DELETE FROM soledad_ia WHERE guild_id=$1', [id]);
            } else {
                await fs.rm(file(id), { force: true });
                await fs.rm(file(id) + '.tmp', { force: true });
            }
            // Una lectura iniciada antes del borrado no debe restaurar el perfil en la caché.
            remember(id, empty());
        });
    }
    return { get, update, removeProfile, storage: pool ? 'PostgreSQL' : 'disco local' };
}

let pool;
if (process.env.DATABASE_URL) {
    const { Pool } = require('pg');
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3, connectionTimeoutMillis: 3000, query_timeout: 5000 });
    pool.on('error', () => console.warn('IA · Conexión a la memoria interrumpida.'));
}
module.exports = { store: createStore({ pool }), createStore, teach, norm, sensitive, InputError };
