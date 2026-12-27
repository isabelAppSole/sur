let busy = false;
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
    const matched = rules.filter(([pattern])=>pattern.test(q)).map(([,hint])=>hint);
    return matched.slice(0,3).join(' ') || 'Identifica la intención, comprueba si faltan datos y responde con claridad.';
}
async function complete(question, history = []) {
    if (!enabled() || busy) return null;
    busy = true;
    try {
        const port = Number(process.env.IA_NEURAL_PORT || 8080);
        if (!Number.isInteger(port) || port < 1024 || port > 65535) return null;
        const response = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', {
            method:'POST', redirect:'error', signal:AbortSignal.timeout(25000),
            headers:{'Content-Type':'application/json'},
            body:JSON.stringify({messages:[{role:'system',content:'Eres Soledad, asistente de Discord. Responde con claridad. No inventes hechos ni afirmes haber ejecutado acciones. Antes de responder, organiza la solución y revisa sus límites. ' + analyze(question)}, ...history.slice(-4), {role:'user',content:question.slice(0,1500)}], max_tokens:180, temperature:0.5, stream:false})
        });
        if (!response.ok) return null;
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
        return typeof result === 'string' ? result.trim().slice(0,4000) : null;
    } catch { return null; }
    finally { busy = false; }
}
module.exports = {enabled,complete,analyze};
