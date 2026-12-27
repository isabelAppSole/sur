const test = require('node:test');
const assert = require('node:assert/strict');
const d = require('discord.js');
test('Discord.js exact version and legacy builders', () => {
    assert.equal(d.version, '14.29.0');
    const row = new d.ActionRowBuilder().addComponents(new d.ButtonBuilder().setCustomId('test').setLabel('Test').setStyle(d.ButtonStyle.Secondary));
    assert.equal(row.toJSON().components.length, 1);
    assert.equal(new d.SlashCommandBuilder().setName('test').setDescription('Test').toJSON().name, 'test');
    assert.ok(d.PermissionFlagsBits.ModerateMembers);
});
test('Components V2 container serialization', () => {
    const container = new d.ContainerBuilder().setAccentColor(0x9b79c6)
        .addTextDisplayComponents(new d.TextDisplayBuilder().setContent('Soledad'))
        .addSeparatorComponents(new d.SeparatorBuilder())
        .addActionRowComponents(new d.ActionRowBuilder().addComponents(new d.ButtonBuilder().setCustomId('test').setLabel('Escuchar').setStyle(d.ButtonStyle.Secondary)));
    assert.equal(container.toJSON().type, 17);
    assert.equal(d.MessageFlags.IsComponentsV2, 32768);
});
test('Voice module exports', () => {
    const voice = require('@discordjs/voice');
    for (const key of ['joinVoiceChannel','createAudioPlayer','createAudioResource','entersState']) assert.equal(typeof voice[key], 'function');
});
