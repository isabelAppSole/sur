'use strict';
const el = id => document.getElementById(id);
const fields = ['tone','length','actions','voice','cloud'];
const demos = { cercana:'¡Hola! ¿Qué hacemos hoy?', directa:'Hola. ¿Qué necesitas?', tutora:'¡Hola! ¿Qué te gustaría aprender hoy?', ingeniosa:'¡Hola! Tengo los circuitos despiertos. ¿Qué resolvemos?' };
const code = location.hash.slice(1);
history.replaceState(null,'','/');
let data;
function lock(text) {
    el('dashboard').hidden = el('logout').hidden = true;
    el('locked').hidden = false;
    el('locked').textContent = text;
}
async function api(path, method='GET', body) {
    const res = await fetch('/api/' + path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const result = await res.json();
    if (!res.ok) {
        if (res.status === 403) lock(result.error);
        throw new Error(result.error);
    }
    return result;
}
function draft() {
    return Object.fromEntries(fields.map(id=>[id,el(id).type === 'checkbox' ? el(id).checked : el(id).value]));
}
function change() {
    const values = draft(), dirty = fields.some(id=>values[id] !== data.config[id]);
    el('save').disabled = el('reset').disabled = !dirty;
    el('message').textContent = dirty ? 'Cambios sin guardar' : '';
    el('preview').textContent = demos[values.tone];
}
function display(info) {
    data = info;
    for (const field of ['name','queries','channel','intents']) el(field).textContent = data[field];
    el('lessons').textContent = data.lessons+' / 500';
    el('memory').textContent = data.paused ? 'En pausa' : 'Respuestas aprendidas';
    el('guard').textContent = data.guard ? 'Activas' : 'Desactivadas';
    el('provider').textContent = data.groq ? 'Permite procesar consultas, archivos y audio solicitados en la nube.' : 'Falta habilitar la clave del proveedor en el alojamiento.';
    el('locked').hidden = true;
    el('dashboard').hidden = el('logout').hidden = false;
    for (const id of fields) el(id)[el(id).type === 'checkbox' ? 'checked' : 'value'] = data.config[id];
    change();
}
for (const id of fields) el(id).addEventListener('change',change);
el('reset').onclick = () => display(data);
el('save').onclick = async () => {
    el('save').disabled = true;
    try {
        display(await api('guild','PUT',{config:draft(),original:data.config,guild:data.guild}));
        el('message').textContent = '✓ Cambios guardados';
    } catch (err) { el('message').textContent = err.message; el('save').disabled = false; }
};
el('logout').onclick = async () => {
    try { await api('logout','POST',{}); lock('Sesión cerrada. Vuelve con /nexus panel desde Discord.'); }
    catch { lock('No se pudo confirmar el cierre. Cierra la ventana y espera a que caduque la sesión.'); }
};
(async()=>{
    if (code) await api('login','POST',{code});
    display(await api('guild'));
})().catch(err=>lock(err.message));
