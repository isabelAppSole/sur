const {SlashCommandBuilder}=require('discord.js');
const guard=require('../utils/global-blacklist');
module.exports={data:new SlashCommandBuilder().setName('guardianblacklist').setDescription('Control privado de sanciones Guardian')
.addSubcommand(s=>s.setName('prueba').setDescription('Enviar simulacion al canal privado'))
.addSubcommand(s=>s.setName('vetar').setDescription('Aplicar veto global confirmado').addUserOption(o=>o.setName('usuario').setDescription('Usuario responsable').setRequired(true)).addStringOption(o=>o.setName('motivo').setDescription('Motivo verificado').setRequired(true).setMaxLength(300)).addStringOption(o=>o.setName('evidencia').setDescription('Resumen sin datos privados').setRequired(true).setMaxLength(700))),
async execute(i){
 await i.deferReply({flags:64});
 const app=await i.client.application.fetch();
 const owner=app.owner;
 if(!(owner?.id===i.user.id||owner?.ownerId===i.user.id))return i.editReply('Solo el propietario de la aplicacion.');
 if(i.options.getSubcommand()==='prueba'){await guard.notify(i.client,i.user,i.guild,null,'Prueba de proteccion antispam','Evento ficticio, sin sancion',true);return i.editReply('Simulacion enviada al canal Guardian.');}
 if(!i.guild)return i.editReply('Ejecuta en el servidor de la infraccion.');
 const user=i.options.getUser('usuario');if(user.bot||user.id===i.user.id)return i.editReply('Usuario no valido.');
 await guard.sanction(i.client,user,i.guild,i.channel,i.options.getString('motivo'),i.options.getString('evidencia'),i.user.id);
 return i.editReply('Veto registrado. Consulta el canal Guardian para comprobar los avisos.');
}};
