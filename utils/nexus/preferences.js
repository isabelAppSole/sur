const { store, teach, norm, InputError } = require('../assistant/store');

const tones = { cercana: 'Sé cercana, cálida y natural.', directa: 'Ve al punto. Evita adornos y emojis.',
    tutora: 'Explica con paciencia, ejemplos concretos y una pregunta que ayude a aprender.',
    ingeniosa: 'Usa humor ligero y algo de ingenio, sin burlarte de nadie.' };
const lengths = { breve: 'Responde en un máximo de cuatro frases salvo petición expresa.',
    normal: 'Adapta la longitud a lo que pidan.', amplia: 'Desarrolla el tema con ejemplos y pasos útiles.' };
const defaults = { tone:'cercana', length:'normal', actions:true, voice:true, cloud:true };

function settings(state) {
    return { ...defaults, ...state.nexus };
}
function validate(config) {
    if (!config || !Object.hasOwn(tones, config.tone) || !Object.hasOwn(lengths, config.length) ||
        ['actions','voice','cloud'].some(k => typeof config[k] !== 'boolean')) throw new InputError('Revisa tus opciones de Nexus.');
    return Object.fromEntries(Object.keys(defaults).map(k => [k, config[k]]));
}
function profileKey(guild, user) {
    if (![guild, user].every(id => /^\d{1,22}$/.test(id))) throw new InputError('Necesito un servidor y un usuario válidos.');
    return 'p_' + guild + '_' + user;
}
function createPreferences(memory) {
    const read = async (guild, user) => (await memory.get(profileKey(guild, user))).profile || null;
    function modify(guild, user, change) {
        return memory.update(profileKey(guild, user), state => {
            if (!state.profile) throw new InputError('Activa tu perfil con `/nexus perfil aceptar:true` antes de guardar preferencias.');
            return change(state.profile);
        });
    }
    function set(guild, user, { consent, alias, tone, length }) {
        return memory.update(profileKey(guild, user), state => {
            if (!state.profile && !consent) throw new InputError('Confirma que aceptas guardar preferencias en este servidor con `aceptar:true`.');
            const p = state.profile ??= { accepted: Date.now(), lessons: [], ratings: { useful:0, improve:0 } };
            if (alias != null) {
                if (!/^[\p{L}][\p{L} '-]{0,23}$/u.test(alias.trim())) throw new InputError('Usa un apodo de hasta 24 letras.');
                p.alias = alias.trim();
            }
            if (tone && Object.hasOwn(tones, tone)) p.tone = tone;
            if (length && Object.hasOwn(lengths, length)) p.length = length;
            return 'Perfil personal guardado. Consulta `/nexus datos` o usa `/nexus olvidar` para borrarlo.';
        });
    }
    function correct(guild, user, question, response) {
        return modify(guild, user, p => {
            if (p.lessons.length >= 30 && !p.lessons.some(v => v.key === norm(question)))
                throw new InputError('Ya tienes 30 correcciones. Quita una con `/nexus quitar`.');
            teach(p, question, response);
            return 'Guardé esta respuesta para tus próximas consultas privadas. Nadie más la recibirá.';
        });
    }
    function rate(guild, user, value) {
        return modify(guild, user, p => {
            if (value === 'useful') { p.ratings.useful++; return 'Gracias. Mantendré tus preferencias actuales.'; }
            if (!Object.hasOwn(lengths, value)) throw new InputError('Opción desconocida.');
            p.length = value;
            p.ratings.improve++;
            return 'Ajusté tu próxima respuesta al estilo **' + value + '**.';
        });
    }
    const erase = (guild, user) => memory.removeProfile(profileKey(guild, user));
    return { read, set, correct, rate, erase, modify };
}

function renderProfile(profile) {
    if (!profile) return 'Tu memoria personal está desactivada. No hay un perfil guardado en este servidor.';
    return ['**Tu perfil de Soledad Nexus**', 'Desde <t:' + Math.floor(profile.accepted / 1000) + ':d>',
        'Apodo privado · ' + (profile.alias || 'Sin configurar'),
        'Tono · ' + (profile.tone || 'Del servidor') + ' · Extensión · ' + (profile.length || 'Del servidor'),
        'Valoraciones positivas · ' + profile.ratings.useful + ' · Ajustes · ' + profile.ratings.improve,
        'Correcciones privadas · ' + profile.lessons.length + '/30',
        'Usa `/nexus olvidar` para eliminar el perfil y el contexto de este servidor.'].join('\n');
}
module.exports = { tones, lengths, defaults, settings, validate, profiles:createPreferences(store), createPreferences, renderProfile };
