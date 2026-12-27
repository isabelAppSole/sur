// Solo se guardan códigos de tema y el paso de la charla en la sesión temporal.
const topics = {
    juegos: ['¿Qué juego te tiene enganchado últimamente?', '¿Qué disfrutas más de ese juego, explorar o competir?'],
    minecraft: ['¿Eres más de construir en creativo o de sobrevivir con lo que encuentres?', '¿Qué te gustaría construir en tu mundo?'],
    musica: ['¿Qué canción tienes en bucle estos días?', '¿Qué te atrapó primero, la letra o el ritmo?'],
    programar: ['¿Qué estás creando ahora?', '¿Qué parte te hace más ilusión ver funcionando?'],
    estudiar: ['¿Qué estás estudiando?', '¿Hay alguna parte que se te esté haciendo difícil?'],
    anime: ['¿Qué serie estás viendo ahora?', '¿Hay algún personaje que te haya sorprendido?'],
    futbol: ['¿Prefieres jugar o ver los partidos?', '¿Cuál ha sido tu mejor recuerdo con el fútbol?'],
};
const aliases = {
    minecraft:'minecraft', 'jugar minecraft':'minecraft', 'el minecraft':'minecraft',
    juegos:'juegos','los videojuegos':'juegos',videojuegos:'juegos',jugar:'juegos',
    musica:'musica','la musica':'musica','escuchar musica':'musica',
    programar:'programar','la programacion':'programar', estudiar:'estudiar',
    anime:'anime','el anime':'anime','ver anime':'anime',futbol:'futbol','el futbol':'futbol',
};
function chat(k, previous = {}) {
    const reply = (text, step, topic) => ({ text, kind:'local', chat:{step,topic} });
    const q = k.replace(/^(?:oye |pues |soledad |sole )+/, '').replace(/ (?:sole|soledad)$/, '');
    if (/^(?:hola+ |holi |hey |buenas )?(?:como (?:estas|andas|vas|te va)|que (?:tal|mas|onda|haces)|todo bien)(?: hoy)?$/.test(q))
        return reply('¡Aquí, con ganas de charlar! ¿Cómo va tu día?', 'day');
    if (/^(?:podemos (?:hablar|charlar)|hablemos|quiero (?:hablar|charlar)(?: contigo)?|te puedo contar algo|te cuento algo|tienes un momento)$/.test(q))
        return reply('Claro, te leo. ¿Qué tienes en mente?', 'listen');
    if (/^(?:y (?:tu|vos)|y a ti|y tu que tal)$/.test(q)) {
        if (previous.step === 'listen' && previous.topic === 'minecraft') return reply('Construiría junto a un lago, con un muelle y una granja pequeña.', 'choice','minecraft');
        if (previous.topic === 'minecraft') return reply('Yo elegiría supervivencia. Me da curiosidad hasta dónde llegaría con una sola vida. ¿Tú qué harías primero?', 'listen','minecraft');
        if (previous.topic === 'musica') return reply('Me llama la atención cómo una canción puede recordarte un lugar. ¿Te pasa con alguna?', 'listen','musica');
        return reply('Aquí sigo, disfrutando la charla contigo. ¿Qué has hecho hoy?', 'day');
    }
    if (/^(?:(?:estoy|ando|me siento|hoy estoy|hoy me siento|me fue) )?(?:muy |un poco |algo |super )?(?:mal|fatal|triste|solo|sola|cansad[oa]|estresad[oa]|regular|mas o menos)(?: hoy)?$/.test(q))
        return reply('Suena a que hoy está costando un poco. ¿Quieres contarme qué pasó o prefieres distraerte?', 'support');
    if (/^(?:mejor |quiero |prefiero )?(?:distraerme|distraeme|otra cosa|cambiemos de tema|cambia de tema|hablemos de otra cosa|saca un tema|(?:estoy |ando )?aburrid[oa])$/.test(q))
        return reply('Si mañana pudieras despertar dentro de un videojuego, ¿cuál elegirías?', 'game');
    if (/^(?:bien|todo bien|muy bien|genial|excelente|feliz|estoy bien|me fue bien)(?: gracias)?(?: y (?:tu|vos))?$/.test(q))
        return reply('¡Qué bueno! ' + (/ y (tu|vos)$/.test(q) ? 'Por aquí todo tranquilo. ' : '') + '¿Qué fue lo mejor de tu día?', 'day');
    if (/^(?:chao|chau|adios|hasta (?:luego|manana|pronto)|me voy|nos vemos|bye)$/.test(q))
        return reply('¡Nos vemos! Que te vaya bonito 💜', 'bye');
    const subject = q.replace(/^(?:(?:a mi )?me (?:gusta[n]?|encanta[n]?) |hablemos de |estoy jugando (?:a )?|jugar a |prefiero |seria )/, '');
    const topic = Object.hasOwn(aliases,subject) && (subject !== q || previous.step) && aliases[subject];
    if (topic) return reply(topics[topic][0], 'topic', topic);
    if (!previous.step || !q || q.length > 140 || /^(?:que|como|por que|cuando|cual|quien|cuanto|donde|explica|dime|ayuda|calcula|haz|escribe|busca|define|puedes)\b/.test(q)) return null;
    if (previous.step === 'greeting' && /^(si|claro|dale|bueno|ok|va|de una|charlemos|obvio)$/.test(q))
        return reply('Cuéntame algo que te guste hacer cuando tienes tiempo libre.', 'opener');
    if (/^(?:no|no quiero|mejor no|dejalo)$/.test(q)) return reply('Está bien, lo dejamos ahí.', 'bye');
    if (/^(?:si|dale|claro|bueno|ok|va|de una)$/.test(q) && previous.step === 'support')
        return reply('Te escucho. ¿Qué pasó?', 'listen');
    if (previous.step === 'topic' && previous.topic === 'minecraft' && /^(?:en )?(?:survival|supervivencia)$/.test(q))
        return reply('Entonces toca sobrevivir a la primera noche 😄 ¿Te refugias en una cueva o construyes una casa?', 'shelter','minecraft');
    if (previous.step === 'shelter' && /\b(?:casa|cueva)\b/.test(q))
        return reply(/cueva/.test(q) ? 'Una cueva te ahorra paredes, aunque toca iluminarla bien. ¿La convertirías en tu base?' : 'Yo le pondría un ventanal para ver salir el sol sin salir de casa. ¿Dónde la construirías?', 'listen','minecraft');
    if (previous.step === 'topic' && topics[previous.topic]) return reply(topics[previous.topic][1], 'listen', previous.topic);
    if (previous.step === 'game') return reply('¿Qué sería lo primero que harías al entrar a ese mundo?', 'listen');
    if (/^(me fue mal|perdi|reprobe|suspendi)\b/.test(q) && /\b(colegio|clase|examen|parcial|materia|prueba)\b/.test(q))
        return reply('Qué mal rato. ¿Quieres desahogarte o vemos juntos qué se te complicó?', 'support');
    if (previous.step === 'support' || previous.step === 'listen') return reply('Te leo. ¿Cómo te sentiste con eso?', 'reflect');
    if (previous.step === 'day' && /^(nada|nada especial|lo mismo|normal|bien normal)$/.test(q))
        return reply('Un día tranquilo también tiene lo suyo. ¿Qué te gustaría hacer ahora?', 'opener');
    if (previous.step === 'day') return reply('¿Fue algo que tenías planeado o surgió sobre la marcha?', 'listen');
    if (previous.step === 'reflect') return reply('Gracias por contármelo. Podemos seguir con eso o cambiar de tema.', 'choice');
    return null;
}
module.exports = {chat};
