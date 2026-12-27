let busy = false;
let lastAttempt = 'activado, aún sin consultas';
function status() {
    if (!enabled()) return 'desactivado · biblioteca y cálculos locales disponibles';
    if (busy) return 'procesando una consulta';
    return lastAttempt;
}
const enabled = () => process.env.IA_NEURAL_LOCAL === 'true';
function analyze(question) {
    const q = String(question).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
        .replace(/\b(?:pq|xq|porq|porqe)\b/g,'por que')
        .replace(/\b(?:q|ke)\b/g,'que').replace(/\b(?:plis|pls|xfa)\b/g,'por favor')
        .replace(/\b(?:kmo|komo)\b/g,'como').replace(/\s+/g,' ').trim();
    const rules = [
        [/\b(compara|diferencias?|versus|mejor que|similitudes?)\b/, 'Compara criterios, similitudes y diferencias.'],
        [/\b(no funciona|no sirve|no me deja|falla|error|bug|se corta)\b/, 'Diagnostica el problema, distingue causas posibles y propone comprobaciones.'],
        [/\b(por que|causas?|razon|motivo)\b/, 'Explica causas y distingue hechos de hipótesis.'],
        [/\b(como|pasos|tutorial|ensename|ayudame a)\b/, 'Explica el procedimiento paso a paso.'],
        [/\b(codigo|programa|javascript|python|sql)\b/, 'Identifica requisitos, propone una solución y una prueba.'],
        [/\b(que es|define|significa|a que se refiere)\b/, 'Define el concepto y ofrece un ejemplo concreto.'],
        [/\b(sigue|continua|amplia|explica mas|mas detalles|otro ejemplo|lo anterior)\b/, 'Recupera el tema del historial; si falta, pide una aclaración.'],
        [/\b(resume|resumen|en pocas palabras)\b/, 'Resume sin perder los puntos esenciales.'],
        [/\b(corrige|mejora|reescribe|arregla)\b/, 'Conserva el objetivo original y explica los cambios.'],
        [/\b(ban|banea|mute|silencia|kick|expulsa|comando)\b/, 'Distingue una consulta de una orden. No afirmes ejecutar acciones: solo el motor autorizado puede hacerlo.']
    ];
    rules.push(
        [/\b(no quiero|no hagas|no ejecutes|sin usar|evita|excepto)\b/, 'Respeta las negaciones y restricciones; no las conviertas en órdenes afirmativas.'],
        [/\b(si|siempre que|a menos que|solo cuando)\b/, 'Identifica las condiciones y no supongas que se cumplen.'],
        [/\b(prefiero|me gustaria|en vez de|mejor usa)\b/, 'Distingue preferencias de requisitos obligatorios.'],
        [/\b(eso|aquello|el anterior|la anterior|lo mismo|el otro)\b/, 'Resuelve referencias con el historial; pregunta si son ambiguas.'],
        [/\b(ademas|tambien|por otro lado|y otra cosa)\b/, 'Separa las solicitudes y atiende cada una.'],
        [/\b(estas seguro|comprueba|verifica|es cierto|fuente)\b/, 'Distingue evidencia disponible de afirmaciones sin verificar.'],
        [/\b(me equivoque|quise decir|me refiero|no era eso)\b/, 'Interpreta la corrección como actualización del contexto.'],
        [/\b(cuanto|cuantos|cuantas|calcula|porcentaje)\b/, 'Identifica cantidades, unidades y operaciones; verifica el resultado.'],
        [/\b(no entiendo|estoy confundido|no entendi)\b/, 'Explica de otra manera, con términos sencillos y un ejemplo.'],
        [/\b(estoy triste|me preocupa|estoy frustrado|me da miedo)\b/, 'Responde con empatía sin diagnosticar ni asumir emociones adicionales.'],
        [/\b(que mas|algo mas|que falta|pendiente)\b/, 'Identifica los elementos pendientes según el contexto.'],
        [/\b(cual es mejor|cual conviene|que recomiendas)\b/, 'Compara alternativas según los requisitos y explica los compromisos.'],
        [/\b(hazlo|dale|adelante|listo|de una|hagale)\b/, 'Identifica la propuesta anterior; no interpretes esto como autorización administrativa.']
    );
    const matched = rules.filter(([pattern])=>pattern.test(q)).map(([,hint])=>hint);
    return matched.slice(0,6).join(' ') || 'Identifica la intención, comprueba si faltan datos y responde con claridad.';
}
async function complete(question, history = []) {
    if (!enabled() || busy) return null;
    busy = true;
    try {
        const port = Number(process.env.IA_NEURAL_PORT || 8080);
        if (!Number.isInteger(port) || port < 1024 || port > 65535) {
            lastAttempt = 'revisa IA_NEURAL_PORT';
            return null;
        }
        lastAttempt = 'último intento sin respuesta válida';
        const response = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', {
            method:'POST', redirect:'error', signal:AbortSignal.timeout(25000),
            headers:{'Content-Type':'application/json'},
            body:JSON.stringify({messages:[{role:'system',content:'Eres Soledad, asistente de Discord. Responde con claridad. No inventes hechos ni afirmes haber ejecutado acciones. Antes de responder, organiza la solución y revisa sus límites. ' + analyze(question)}, ...history.slice(-4), {role:'user',content:question.slice(0,1500)}], max_tokens:180, temperature:0.5, stream:false})
        });
        if (!response.ok) {
            lastAttempt = 'último intento HTTP ' + response.status;
            await response.body?.cancel().catch(()=>{});
            return null;
        }
        const reader = response.body.getReader();
        let size = 0; const chunks = [];
        try {
            while (true) {
                const {done,value} = await reader.read();
                if (done) break;
                size += value.length;
                if (size > 65536) return null;
                chunks.push(Buffer.from(value));
            }
        } finally { await reader.cancel().catch(()=>{}); }
        const result = JSON.parse(Buffer.concat(chunks).toString('utf8')).choices?.[0]?.message?.content;
        if (typeof result !== 'string' || !result.trim()) return null;
        lastAttempt = 'respondió en el último intento';
        return result.trim().slice(0,4000);
    } catch (error) {
        if (error.name === 'TimeoutError') lastAttempt = 'tiempo agotado en el último intento';
        else if (error instanceof TypeError) lastAttempt = 'sin conexión · revisa llama-server e IA_NEURAL_PORT';
        return null;
    }
    finally { busy = false; }
}
module.exports = {enabled,complete,analyze,status};
