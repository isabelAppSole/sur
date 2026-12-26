const clientId = process.env.CLIENT_ID;

console.log('=== INFORMACIÓN DE INVITACIÓN DEL BOT ===');
console.log(`Client ID: ${clientId}`);
console.log('');

// Enlace con permisos básicos y comandos slash
const basicUrl = require('./utils/nexus/platform').invite(clientId);
console.log('ENLACE DE INVITACIÓN (Básico):');
console.log(basicUrl);
console.log('');

// Enlace solo con comandos slash (mínimo)
const minimalUrl = `https://discord.com/api/oauth2/authorize?client_id=${clientId}&scope=applications.commands`;
console.log('ENLACE DE INVITACIÓN (Solo comandos):');
console.log(minimalUrl);
console.log('');
