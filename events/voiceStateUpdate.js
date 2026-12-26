const { Events } = require('discord.js');
const { voiceChanged } = require('../utils/nexus/voice');

module.exports = {
    name: Events.VoiceStateUpdate,
    execute(previous, current) {
        voiceChanged(current);
    },
};
