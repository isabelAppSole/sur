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

// Canonicaliza únicamente envoltorios conversacionales; conserva negaciones y números.
function lessonKey(text) {
    return norm(text)
        .replace(/^(?:(?:sole|soledad|oye|hola|porfa|plis)\s+)*/,'')
        .replace(/\b(?:q|ke|k)\b/g,'que')
        .replace(/^(?:puedes |podrias )?(?:decirme |dime |explicame |cuentame )/,'')
        .replace(/\s+(?:por favor|porfa|plis|please)$/,'')
        .trim();
}

function findLesson(question, lessons) {
    const key = norm(question);
    const exact = lessons.find(l => key === l.key);
    if (exact) return exact;
    const canonical = lessonKey(question);
    if (!canonical) return null;
    const variants = lessons.filter(l => lessonKey(l.key) === canonical);
    if (variants.length === 1) return variants[0];
    if (variants.length > 1) return null;
    const wanted = terms(canonical);
    if (!wanted.size || wanted.size > 16) return null;
    const candidates = lessons.filter(l => {
        const known = terms(lessonKey(l.key));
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
    const query = terms(lessonKey(question));
    if (!query.size || query.size > 12) return [];
    return lessons.map(item => {
        const keys = terms(lessonKey(item.key));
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

base.push(...[
['Ontología metafísica ser existencia','La ontología estudia qué significa existir y qué tipos de entidades existen. Distingue, por ejemplo, entre objetos físicos, propiedades y relaciones. No existe consenso sobre si todos estos tipos tienen el mismo modo de ser.'],
['Aristóteles potencia acto dinamis energeia','La potencia es una capacidad real de llegar a ser o actuar; el acto es su realización. Una semilla puede convertirse en árbol, pero necesita condiciones adecuadas. La distinción explica el cambio sin reducirlo a una aparición desde la nada.'],
['Heidegger ser tiempo existencia','Heidegger distingue el ser de los entes y analiza la existencia humana como ser-en-el-mundo. La temporalidad, la comprensión y la finitud son centrales en Ser y tiempo. Su proyecto no equivale simplemente a la metafísica aristotélica.'],
['Epistemología conocimiento verdad','La epistemología examina qué cuenta como conocimiento, qué justifica una creencia y cómo distinguir evidencia de opinión. Una creencia verdadera puede ser verdadera por casualidad; por eso la justificación importa.'],
['Ética moral','La ética estudia cómo debemos actuar. El consecuencialismo evalúa resultados, la deontología deberes y la ética de la virtud el carácter. Pueden llegar a conclusiones distintas ante un mismo caso.'],
['Python programación','Python usa indentación para delimitar bloques. Ejemplo: print(sum([1, 2, 3])) devuelve 6. Las funciones permiten reutilizar operaciones y las excepciones manejar errores.'],
['SQL PostgreSQL bases datos','SQL permite consultar y modificar datos relacionales. SELECT recupera filas, INSERT añade registros y UPDATE modifica registros. Usa parámetros en lugar de concatenar entradas del usuario para prevenir inyección SQL.'],
['Git GitHub repositorio','Git registra versiones del código. Un commit guarda un cambio, una rama permite trabajar de forma aislada y una fusión combina cambios. GitHub aloja repositorios y facilita la revisión.'],
['Algoritmos complejidad','Un algoritmo es una secuencia finita de pasos para resolver un problema. La notación O grande describe cómo crece el costo con el tamaño de la entrada. Una búsqueda lineal es O(n); una binaria sobre datos ordenados es O(log n).'],
['Redes neuronales aprendizaje automático','Una red neuronal transforma entradas mediante capas de parámetros aprendidos. El entrenamiento ajusta esos parámetros para reducir una función de pérdida. Recuperar documentos no equivale a entrenar una red.'],
['Física energía movimiento','La energía es una magnitud que se conserva en un sistema aislado. La energía cinética clásica es mv²/2. La fuerza neta produce aceleración según F=ma en mecánica newtoniana.'],
['Biología evolución selección natural','La selección natural ocurre cuando diferencias hereditarias influyen en la reproducción. Las poblaciones cambian a través de generaciones; los individuos no evolucionan genéticamente por necesidad.'],
['Matemáticas lógica argumentos','Un argumento deductivo válido garantiza que si sus premisas son verdaderas, su conclusión también lo es. La validez no garantiza que las premisas sean verdaderas. Un contraejemplo basta para refutar una afirmación universal.']
].map(([title,text])=>({title,text})));
let library;
async function readLibrary() {
    const rows = [...base, ...require('./topics')];
    if (process.env.IA_LIBRARY_PATH) {
        const { open } = require('node:fs/promises');
        const file = await open(process.env.IA_LIBRARY_PATH, 'r');
        try {
            for await (const line of file.readLines()) {
                if (rows.length >= 2000) break;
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

const comparisons = [
    [['python','javascript'],'Ambos son lenguajes de propósito general con tipado dinámico.','Python utiliza indentación para delimitar bloques; JavaScript utiliza llaves y es el lenguaje nativo de scripting de los navegadores.','Para interfaces web, JavaScript es una opción directa; Python es habitual en automatización y análisis de datos.'],
    [['platon','aristoteles'],'Ambos investigan el conocimiento, la realidad y la vida buena.','Platón distingue las formas inteligibles de las cosas sensibles; Aristóteles explica las sustancias sensibles mediante materia y forma.','Sus diferencias afectan cómo explican el conocimiento y el cambio.'],
    [['ontologia','epistemologia'],'Ambas son áreas fundamentales de la filosofía.','La ontología pregunta qué existe; la epistemología pregunta cómo conocemos y justificamos nuestras creencias.','Una afirmación sobre la existencia puede examinarse desde ambas perspectivas.'],
    [['html','css'],'Ambos se utilizan para construir páginas web.','HTML estructura el contenido; CSS controla su presentación.','Son complementarios, no sustitutos.'],
    [['ram','almacenamiento'],'Ambos conservan datos utilizados por un equipo.','La RAM habitual es volátil y sirve al trabajo inmediato; el almacenamiento persistente conserva archivos al apagar el equipo.','Más almacenamiento no equivale a más RAM.'],
    [['correlacion','causalidad'],'Ambas describen relaciones entre variables.','La correlación expresa asociación; la causalidad implica que una variable influye en otra.','Una asociación por sí sola no demuestra causalidad.']
];
async function compareLocal(question) {
    const q = norm(question).replace(/^(?:(?:sole|soledad|oye|porfa|plis)\s+)*/,'').replace(/\s+(?:plis|porfa)$/,'');
    const m = q.match(/^(?:cual es la |que |q )?(?:diferencias? entre|semejanzas? entre|compara|comparacion entre)\s+(.+?)\s+(?:y|con|vs)\s+(.+)$/) || q.match(/^(.+?)\s+(?:vs|versus)\s+(.+)$/);
    if (!m) return null;
    const names = m.slice(1).map(x=>x.replace(/^(?:el|la|los|las)\s+/,'').trim());
    const pair = comparisons.find(([keys])=>keys.every(key=>names.includes(key)));
    if (pair) return '**Comparación: '+names.join(' y ')+'**\n\n**Semejanzas:** '+pair[1]+'\n\n**Diferencias:** '+pair[2]+'\n\n**Conclusión:** '+pair[3];
    const answers = await Promise.all(names.map(name=>localLookup(name,false,true)));
    if (!answers.every(Boolean) || answers[0]===answers[1]) return null;
    return '**Comparación de conceptos**\n\n'+answers.join('\n\n')+'\n\nEstas definiciones permiten contrastarlos. No tengo una comparación específica verificada entre ambos.';
}

async function localLookup(question, expand = false, skipComparison = false) {
    if (!skipComparison && question.length <= 180) {
        const comparison = await compareLocal(question);
        if (comparison) return comparison;
    }
    if (question.length > 180) return null;
    const intent = norm(question);
    const beginner = /\b(?:para principiantes|desde cero|de forma sencilla|como principiante|en palabras simples)\b/.test(intent);
    const advanced = /\b(?:nivel avanzado|nivel tecnico|en profundidad|nivel universitario)\b/.test(intent);
    const detailed = advanced || /\b(?:detalladamente|a fondo|mas detalle|explicacion completa|profundiza)\b/.test(intent);
    const brief = /\b(?:brevemente|resumen|en pocas palabras|resumido)\b/.test(intent);
    const example = /\b(?:ejemplo|ejemplos)\b/.test(intent);
    const target = terms(norm(question).replace(/\b(?:para principiantes|desde cero|de forma sencilla|como principiante|en palabras simples|nivel avanzado|nivel tecnico|en profundidad|nivel universitario)\b/g,' ').replace(/\b(?:a fondo|mas detalle|explicacion completa|profundiza|en pocas palabras|resumido|resumen|ejemplos?|con)\b/g,' ').replace(/\b(?:q|ke|k)\b/g,'que').replace(/\b(?:sole|soledad|plis|porfa|oye|podrias|explicame|explica|hablame|cuentame|fue|era|decia|pensaba|definicion|concepto|brevemente|detalladamente)\b/g,' ').replace(/^(?:oye |porfa |plis )*(?:q|ke|k|que) (?:es|ez|son) /,'').replace(/ (?:plis|porfa)$/,''));
    if (!target.size || target.size > 10) return null;
    library ??= readLibrary().catch(() => { console.warn('IA · No se pudo abrir la biblioteca adicional.'); return base; })
        .then(rows => rows.map(row => ({ ...row, words: terms(row.title) })));
    let best = null, score = 0, tied = false;
    const rows = await library;
    // Una errata por pregunta. Las palabras exactas tienen prioridad sobre las aproximadas.
    const corrected = new Set(target);
    for (const word of target) {
        if (word.length<5 || rows.some(row=>row.words.has(word))) continue;
        const candidates=new Set();
        for (const row of rows) for (const term of row.words) if (similar(word,term)) candidates.add(term);
        if (candidates.size===1) {
            corrected.delete(word);
            corrected.add([...candidates][0]);
            break;
        }
    }
    for (const row of rows) {
        const common = [...corrected].filter(word => row.words.has(word)).length;
        if (!common || common / target.size < 0.65) continue;
        const value = 2 * common / (target.size + row.words.size);
        if (value > score) { score = value; best = row; tied = false; }
        else if (value === score) tied = true;
    }
    if (!best || tied || score < 0.32) {
        // Una palabra distintiva puede identificar un tema con varios alias.
        if (corrected.size === 1) {
            const word = [...corrected][0];
            const matches = rows.filter(row => row.words.has(word));
            if (matches.length === 1 && word.length >= 4) best = matches[0];
            else return null;
        } else return null;
    }
    if (expand && best.example) return '**' + best.title + ' · Ejemplo**\n' + best.example;
    const sentences = best.text.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [best.text];
    const body = brief ? sentences[0].trim() : best.text;
    const sections = ['**' + best.title + '**', body];
    if (!brief && (example || detailed || beginner) && best.example) sections.push('**Ejemplo práctico**\n' + best.example);
    if (detailed && !brief) {
        const related = rows.filter(row => row !== best && [...best.words].some(word => row.words.has(word)))
            .sort((a,b) => [...best.words].filter(w=>b.words.has(w)).length - [...best.words].filter(w=>a.words.has(w)).length)
            .slice(0,2);
        if (related.length) sections.push('**Conceptos relacionados**\n' + related.map(row => '• **' + row.title + ':** ' + row.text + (row.source ? ' <'+row.source+'>' : '')).join('\n'));
    }
    if (advanced) sections.push('**Para profundizar:** identifica los supuestos de esta explicación y contrástalos con un caso concreto. La biblioteca local ofrece una introducción, no una exposición técnica exhaustiva.');
    if (beginner && !best.example && !brief) sections.push('Si algún término no queda claro, puedes preguntarme por su significado por separado.');
    if (best.source) sections.push('<' + best.source + '>');
    return sections.join('\n\n');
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
function reasonMath(text) {
    const q = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[¿?¡!]/g,'').trim();
    const number = '(-?\\d{1,12}(?:[.,]\\d{1,6})?)';
    const n = v => Number(v.replace(',','.'));
    const fmt = v => Number(v.toPrecision(12)).toString();
    let m = q.match(new RegExp('^(?:calcula |cuanto es |cuanto da |cual es )?(?:el )?'+number+'\\s*(?:%|por ciento) de '+number+'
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
));
    if (m) {
        const a=n(m[1]), b=n(m[2]);
        return '**Resultado: '+fmt(a*b/100)+'**\nMultiplica '+fmt(b)+' por '+fmt(a)+' y divide entre 100.';
    }
    m=q.match(new RegExp('^(?:si )?'+number+' (?:unidades|productos|articulos) cuestan '+number+'[,]? (?:cuanto cuestan|cuanto costarian) '+number+'(?: unidades| productos| articulos)?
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
));
    if(m) {
        const a=n(m[1]), b=n(m[2]), c=n(m[3]);
        if(a<=0 || b<0 || c<0) return 'Necesito cantidades válidas y una cantidad inicial mayor que cero.';
        return '**Resultado: '+fmt(b/a*c)+'**\n1. Precio unitario: '+fmt(b)+' / '+fmt(a)+' = '+fmt(b/a)+'.\n2. Multiplica por '+fmt(c)+'.\nSupongo que el precio unitario no cambia.';
    }
    m=q.match(new RegExp('^(?:cuanto es |calcula )?'+number+' (?:mas|menos|por|dividido entre|dividido por) '+number+'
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
));
    if(m) {
        const a=n(m[1]), b=n(m[2]), op=q.match(/ (mas|menos|por|dividido entre|dividido por) /)[1];
        if(op.startsWith('dividido') && b===0) return 'No se puede dividir entre cero.';
        const value=op==='mas'?a+b:op==='menos'?a-b:op==='por'?a*b:a/b;
        return '**Resultado: '+fmt(value)+'**\nOperación: '+fmt(a)+' '+op+' '+fmt(b)+'.';
    }
    return null;
}

function calculate(text) {
    const reasoning = reasonMath(text);
    if (reasoning) return reasoning;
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
