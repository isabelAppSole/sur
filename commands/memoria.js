const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { store, InputError, norm, teach } = require('../utils/assistant/store');
const { engine } = require('../utils/assistant/engine');

const question = o => o.setName('pregunta').setDescription('Pregunta sin información privada').setMaxLength(180).setRequired(true);
const data = new SlashCommandBuilder().setName('memoria').setDescription('Administra el conocimiento de Soledad en este servidor')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('estado').setDescription('Consulta la memoria y su almacenamiento'))
    .addSubcommand(s => s.setName('ensenar').setDescription('Añade o corrige una respuesta compartida en este servidor')
        .addStringOption(question).addStringOption(o => o.setName('respuesta').setDescription('Respuesta pública verificada').setRequired(true).setMaxLength(1000)))
    .addSubcommand(s => s.setName('lista').setDescription('Muestra diez preguntas aprendidas por página')
        .addIntegerOption(o => o.setName('pagina').setDescription('Página').setMinValue(1).setMaxValue(50)))
    .addSubcommand(s => s.setName('quitar').setDescription('Elimina solo una respuesta').addStringOption(question))
    .addSubcommand(s => s.setName('pausar').setDescription('Pausa la memoria de chat y las respuestas enseñadas'))
    .addSubcommand(s => s.setName('reanudar').setDescription('Reactiva la memoria'))
    .addSubcommand(s => s.setName('borrar').setDescription('Elimina todas las respuestas enseñadas y el contexto del servidor')
        .addStringOption(o => o.setName('confirmar').setDescription('Escribe BORRAR para confirmar').setRequired(true)));

async function execute(i) {
    if (!i.guildId || !i.memberPermissions?.has(PermissionFlagsBits.ManageGuild))
        return i.reply({ content: 'Necesitas Administrar servidor.', flags: 64 });
    await i.deferReply({ flags: 64 });
    const action = i.options.getSubcommand();
    try {
        if (action === 'estado' || action === 'lista') {
            const { lessons, paused, people = [] } = await store.get(i.guildId);
            const stats = engine.stats(i.guildId);
            if (action === 'estado') return i.editReply('**Memoria de Soledad** · ' + (paused ? 'pausada' : 'activa') +
                '\n' + lessons.length + '/500 respuestas compartidas · ' + people.length + '/500 fichas · ' + store.storage +
                '\nDesde el arranque · ' + stats.total + ' consultas públicas en ' + stats.patterns + ' categorías.' +
                '\nEl chat temporal se separa por usuario, canal y privacidad. Caduca tras 30 minutos de inactividad.');
            const page = i.options.getInteger('pagina') || 1;
            const lines = lessons.slice((page - 1) * 10, page * 10).map((l, n) => ((page - 1) * 10 + n + 1) + '. ' + l.q);
            return i.editReply({ content: lines.length ? '**Preguntas · ' + page + '/' + Math.ceil(lessons.length / 10) + '**\n' + lines.join('\n') : 'Sin preguntas en esta página.', allowedMentions: { parse: [] } });
        }
        const message = await store.update(i.guildId, state => {
            if (action === 'ensenar') return teach(state, i.options.getString('pregunta'), i.options.getString('respuesta'));
            if (action === 'quitar') {
                const index = state.lessons.findIndex(l => l.key === norm(i.options.getString('pregunta')));
                if (index < 0) throw new InputError('Pregunta desconocida. Usa `/memoria lista`.');
                state.lessons.splice(index, 1);
                return 'Eliminé esa respuesta.';
            }
            if (action === 'borrar') {
                if (i.options.getString('confirmar') !== 'BORRAR') throw new InputError('Escribe BORRAR para confirmar. No he cambiado nada.');
                state.lessons = [];
                state.people = [];
                return 'Borré las respuestas y el contexto de este servidor. Los mensajes de Discord se conservan.';
            }
            if (!['pausar', 'reanudar'].includes(action)) throw new InputError('Acción desconocida.');
            state.paused = action === 'pausar';
            return state.paused ? 'Memoria pausada. Conservo las lecciones sin usarlas.' : 'Memoria activa.';
        });
        if (['pausar', 'borrar', 'quitar'].includes(action)) engine.clearGuild(i.guildId, action === 'borrar');
        return i.editReply(message);
    } catch (err) { return i.editReply(err instanceof InputError ? err.message : 'No pude consultar o actualizar la memoria.'); }
}
module.exports = { data, guildOnly: true, execute };
