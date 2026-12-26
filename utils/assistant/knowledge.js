const { norm, sensitive, InputError } = require('./store');

const ignore = new Set('a el la las los lo un una se de del mi al para es son hay me como que quien cual cuales cuando donde puedo quiero saber por favor dime explica explicame significa en sobre sirve y cuentame hablame puedes podrias'.split(' '));
const terms = s => new Set(norm(s).split(' ').filter(w => w && !ignore.has(w)));

// Un solo error de escritura o una transposición. No confundir números distintos.
function similar(a, b) {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1 || /\d/.test(a + b)) return false;
    let pos = 0;
    while (a[pos] === b[pos]) pos++;
    if (a.length !== b.length) return a.length > b.length ? a.slice(pos + 1) === b.slice(pos) : b.slice(pos + 1) === a.slice(pos);
    return a.slice(pos + 1) === b.slice(pos + 1) ||
        (a[pos] === b[pos + 1] && b[pos] === a[pos + 1] && a.slice(pos + 2) === b.slice(pos + 2));
}

function findLesson(question, lessons) {
    const key = norm(question);
    const exact = lessons.find(l => key === l.key);
    if (exact) return exact;
    const wanted = terms(key);
    if (!wanted.size || wanted.size > 16) return null;
    const candidates = lessons.filter(l => {
        const known = terms(l.key);
        if (known.size !== wanted.size) return false;
        let corrections = 0;
        for (const word of wanted) {
            if (known.delete(word)) continue;
            if (++corrections > 1) return false;
            const match = [...known].find(t => similar(word, t));
            if (!match) return false;
            known.delete(match);
        }
        return true;
    });
    return candidates.length === 1 ? candidates[0] : null;
}

function suggestions(question, lessons) {
    const query = terms(question);
    if (!query.size || query.size > 12) return [];
    return lessons.map(item => {
        const keys = terms(item.key);
        const overlap = [...query].filter(word => keys.has(word)).length;
        return { item, score: 2 * overlap / (keys.size + query.size) };
    }).filter(r => r.score >= 0.62)
        .sort((a, b) => b.score - a.score).slice(0, 3).map(r => r.item);
}

// Extracción local. El número de línea se refiere al texto original, sin reformularlo.
function excerpts(question, text) {
    const query = terms(question);
    const summary = /\b(resume|resumen|resumir|sintetiza|ideas principales|puntos clave|summarize)\b/.test(norm(question));
    for (const w of ['busca','encuentra','archivo','documento','texto','segun','indica','dice','aparece','lineas','linea']) query.delete(w);
    const rows = [], freq = new Map();
    text.split(/\r?\n/).forEach((line, n) => {
        for (const part of line.split(/(?<=[.!?])\s+/u)) {
            const words = terms(part);
            if (!words.size) continue;
            rows.push({ line: n + 1, part, words, pos: rows.length });
            for (const word of words) freq.set(word, (freq.get(word) || 0) + 1);
        }
    });
    const ranked = rows.map(row => {
        const matches = [...row.words].filter(w => query.has(w));
        const score = summary ? [...row.words].reduce((sum, w) => sum + Math.log1p(freq.get(w)), 0) / Math.sqrt(row.words.size)
            : matches.reduce((sum, w) => sum + 1 + Math.log(rows.length / freq.get(w)), 0);
        const offset = row.part.toLowerCase().indexOf(matches[0] || '');
        const start = Math.max(0, offset - 120);
        const part = (start ? '…' : '') + row.part.slice(start, start + 390) + (row.part.length > start + 390 ? '…' : '');
        return { ...row, score, part };
    }).filter(r => r.score > 0).sort((a, b) => b.score - a.score);
    if (!ranked.length) return 'No encontré palabras en común. Prueba con otra palabra del archivo o pide «resume».';
    const selected = ranked.slice(0, 4).sort((a, b) => a.pos - b.pos);
    return (summary ? '**Ideas principales del archivo**' : '**Coincidencias en el archivo**') +
        '\n' + selected.map(r => 'L' + r.line + ' · ' + r.part).join('\n\n');
}

const base = [
    ['Discord', 'Una plataforma para conversar por texto, voz y vídeo. Un servidor reúne canales y miembros. Los roles definen permisos y el acceso a cada canal.'],
    ['Roles de Discord', 'Los roles reúnen permisos. En Ajustes del servidor → Roles puedes crearlos y ordenarlos. Un bot solo puede gestionar roles por debajo de su rol más alto.'],
    ['Inteligencia artificial', 'Es el estudio de sistemas capaces de realizar tareas como reconocer patrones, planificar y generar lenguaje. Un motor de reglas aplica instrucciones explícitas. Un modelo entrenado generaliza a partir de ejemplos y puede equivocarse.'],
    ['Filosofía', 'La filosofía investiga los fundamentos de lo que creemos y hacemos mediante conceptos, argumentos y objeciones. La metafísica pregunta qué existe, la epistemología cómo lo sabemos y la ética cómo debemos actuar. Por ejemplo, si cambiamos con los años, ¿qué nos permite decir que seguimos siendo la misma persona?'],
    ['Programación', 'Programar es expresar una solución como instrucciones que una máquina puede ejecutar. Empieza por definir entradas, resultado esperado y casos límite. Luego implementa y prueba cada caso.'],
    ['API', 'Una API es un acuerdo para que dos programas se comuniquen. Define qué se puede solicitar, los datos que necesita y la forma de la respuesta. El bot usa la API de Discord para publicar mensajes.'],
    ['JavaScript', 'JavaScript es un lenguaje que permite trabajar en navegadores y en servidores con Node.js. Este bot usa eventos para ejecutar funciones cuando llega un mensaje o un comando.'],
].map(([title, text]) => ({ title, text }));

let library;
async function readLibrary() {
    const rows = [...base];
    if (process.env.IA_LIBRARY_PATH) {
        const { open } = require('node:fs/promises');
        const file = await open(process.env.IA_LIBRARY_PATH, 'r');
        try {
            for await (const line of file.readLines()) {
                if (rows.length >= 10007) break;
                if (!line || line.length > 50000) continue;
                let item;
                try { item = JSON.parse(line); } catch { continue; }
                if (typeof item?.title !== 'string' || typeof item.text !== 'string' || !item.text.trim()) continue;
                rows.push({ title: item.title.slice(0, 140), text: item.text.slice(0, 2500),
                    source: typeof item.source === 'string' && /^https:\/\/[^\s<>]{1,300}$/.test(item.source) ? item.source : null });
            }
        } finally { await file.close(); }
    }
    return rows;
}

async function localLookup(question) {
    if (question.length > 180) return null;
    const target = terms(question);
    if (!target.size || target.size > 10) return null;
    library ??= readLibrary().catch(() => { console.warn('IA · No se pudo abrir la biblioteca adicional.'); return base; })
        .then(rows => rows.map(row => ({ ...row, words: terms(row.title) })));
    let best = null, score = 0, tied = false;
    for (const row of await library) {
        const common = [...target].filter(word => row.words.has(word)).length;
        if (common !== target.size || !common) continue;
        const value = common / row.words.size;
        if (value > score) { score = value; best = row; tied = false; }
        else if (value === score) tied = true;
    }
    if (!best || tied || score < 0.5) return null;
    return '**' + best.title + '**\n' + best.text + (best.source ? '\n<' + best.source + '>' : '');
}

async function wikipedia(question, lang = 'es', request = fetch) {
    const topic = question.trim().replace(/^[¿¡\s]*(?:qué es|que es|qui[eé]n (?:es|fue)|busca|explica(?:me)?|háblame de)\s+/i, '').replace(/[?!¿¡]/g, '');
    if (!topic || topic.length > 180 || sensitive(topic) || /https?:|[<>@]|www\.|\d{6}/i.test(topic))
        throw new InputError('Escribe solo el tema que quieres buscar, sin enlaces, menciones ni datos personales.');
    const domain = ['es', 'en', 'fr', 'pt'].includes(lang) ? lang : 'es';
    const url = new URL('https://' + domain + '.wikipedia.org/w/api.php');
    url.search = new URLSearchParams({
        action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: topic,
        gsrlimit: '3', gsrnamespace: '0', prop: 'extracts', exintro: '1', explaintext: '1', exchars: '1000', exlimit: '3',
    });
    const res = await request(url, { signal: AbortSignal.timeout(6000), redirect: 'error',
        headers: { 'User-Agent': 'SoledadDiscordBot/1.0 (https://github.com/isabelAppSole/sur)' } });
    if (!res.ok) throw new Error('wiki');
    const pages = (await res.json()).query?.pages || [];
    return pages.filter(p => p.extract && Number.isInteger(p.pageid))
        .sort((a, b) => a.index - b.index).slice(0, 2)
        .map(p => '**' + p.title + '**\n' + p.extract.slice(0, 1100) + '\n<https://' + domain + '.wikipedia.org/?curid=' + p.pageid + '>')
        .join('\n\n') || null;
}

// Gramática limitada de operaciones aritméticas, sin evaluar código del usuario.
function calculate(text) {
    const raw = text.toLowerCase().replace(/^[¿\s]*(?:calcula|cu[aá]nto (?:es|da)|resuelve)\s*/u, '')
        .replace(/[=?\s]+$/, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '.').trim();
    if (raw.length > 120 || !/^[\d.+*/()\s-]+$/.test(raw) || !/\d/.test(raw) || !/[+*/-]/.test(raw)) return null;
    const tokens = raw.match(/\d+(?:\.\d+)?|\.\d+|[^\s]/g);
    let i = 0;
    function factor() {
        const token = tokens[i++];
        if (token === '-') return -factor();
        if (token === '+') return factor();
        if (token === '(') {
            const n = sum();
            if (tokens[i++] !== ')') throw Error();
            return n;
        }
        if (!Number.isFinite(Number(token))) throw Error();
        return Number(token);
    }
    function product() {
        let n = factor();
        while (['*', '/'].includes(tokens[i])) {
            const op = tokens[i++], rhs = factor();
            n = op === '*' ? n * rhs : n / rhs;
            if (!Number.isFinite(n)) throw Error();
        }
        return n;
    }
    function sum() {
        let n = product();
        while (['+', '-'].includes(tokens[i])) n += (tokens[i++] === '+' ? 1 : -1) * product();
        return n;
    }
    try {
        const n = sum();
        if (i < tokens.length || !Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER) throw Error();
        return '`' + raw + '` = **' + Number(n.toPrecision(14)) + '**';
    } catch { return 'Revisa los paréntesis, el tamaño de los números y las divisiones por cero.'; }
}

module.exports = { localLookup, wikipedia, calculate, similar, findLesson, suggestions, excerpts };
