let busy = false;
const enabled = () => process.env.IA_NEURAL_LOCAL === 'true';
function analyze(question) {
    const q = question.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
    if (/\b(compara|diferencia|versus)\b/.test(q)) return 'Compara criterios, similitudes y diferencias.';
    if (/\b(por que|causa|razon)\b/.test(q)) return 'Explica causas y distingue hechos de hipótesis.';
    if (/\b(codigo|programa|error|javascript|python)\b/.test(q)) return 'Identifica requisitos, propone una solución y una prueba.';
    if (/\b(que es|define|significa)\b/.test(q)) return 'Define el concepto y ofrece un ejemplo concreto.';
    return 'Identifica la intención, comprueba si faltan datos y responde con claridad.';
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
