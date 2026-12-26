const { SlashCommandBuilder } = require('discord.js');
const { slash } = require('../utils/assistant/discord');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ia')
        .setDescription('Habla con Soledad. El modo automático puede usar Groq.')
        .setDescriptionLocalizations({ 'en-US': 'Chat with Soledad. Automatic mode may use Groq.', 'en-GB': 'Chat with Soledad. Automatic mode may use Groq.' })
        .addStringOption(o => o.setName('pregunta').setNameLocalizations({ 'en-US': 'question', 'en-GB': 'question' })
            .setDescription('Tu pregunta o instrucción').setRequired(true).setMaxLength(4000))
        .addStringOption(o => o.setName('modo').setDescription('Elige cómo responderé').addChoices(
            { name: 'Automático', value: 'auto' }, { name: 'Local · sin enviar a la nube', value: 'local' },
            { name: 'Programación', value: 'codigo' }, { name: 'Estudio', value: 'estudio' },
            { name: 'Análisis profundo', value: 'analizar' }, { name: 'Escritura creativa', value: 'creativo' },
            { name: 'Investigar en Wikipedia con fuentes', value: 'wiki' }))
        .addBooleanOption(o => o.setName('privado').setDescription('Solo tú verás la respuesta en Discord. Usa un historial separado.'))
        .addBooleanOption(o => o.setName('nuevo').setDescription('Empezar sin usar el contexto anterior'))
        .addAttachmentOption(o => o.setName('archivo').setDescription('Imagen, texto o código para Groq. En modo local solo texto y código. Oculta datos privados.')),
    alias: 'ai',
    execute: slash,
};
