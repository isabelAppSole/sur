const {Pool}=require('pg');
const {EmbedBuilder}=require('discord.js');
let pool;
function db(){if(!process.env.DATABASE_URL)throw Error('DATABASE_URL required');return pool ||= new Pool({connectionString:process.env.DATABASE_URL,max:2,connectionTimeoutMillis:5000,idleTimeoutMillis:10000});}
async function blocked(id){return (await db().query('SELECT 1 FROM guardian_user_blacklist WHERE user_id=$1',[id])).rowCount>0;}
async function card(user,reason,test=false){
 const {createCanvas,loadImage}=require('@napi-rs/canvas');
 const c=createCanvas(1200,400),x=c.getContext('2d');
 x.fillStyle='#24132f';x.fillRect(0,0,1200,400);
 try{x.drawImage(await loadImage(require('node:path').join(__dirname,'../assets/blacklist-banner.png')),0,0,1200,400);}catch{}
 x.fillStyle='#130b20dd';x.fillRect(410,0,790,400);
 x.save();x.beginPath();x.arc(200,160,85,0,Math.PI*2);x.clip();
 try{x.drawImage(await loadImage(user.displayAvatarURL({extension:'png',size:256})),115,75,170,170);}catch{x.fillStyle='#555';x.fillRect(115,75,170,170);}x.restore();
 x.strokeStyle='#ff354f';x.lineWidth=8;x.beginPath();x.arc(200,160,89,0,Math.PI*2);x.stroke();
 x.fillStyle='#b91c35';x.fillRect(100,270,200,50);x.fillStyle='white';x.font='bold 30px sans-serif';x.textAlign='center';x.fillText(test?'PRUEBA':'[VETADO]',200,305);
 x.textAlign='left';x.font='bold 36px sans-serif';x.fillText(test?'SIMULACION':'ACCESO REVOCADO',440,65);
 x.font='24px sans-serif';x.fillText(user.username.slice(0,35),440,110);
 x.fillText('ID: '+user.id,440,145);x.fillText('Duracion: permanente',440,185);
 let line='',y=230;for(const word of reason.slice(0,300).split(/\s+/)){if(x.measureText(line+' '+word).width>700){x.fillText(line,440,y);y+=30;line='';}line+=(line?' ':'')+word;if(y>350)break;}x.fillText(line,440,y);
 return c.toBuffer('image/png');
}
async function notify(client,user,guild,channel,reason,evidence,test=false){
 const image=await card(user,reason,test);
 const prefix=test?'SIMULACION — no se aplico ninguna sancion. ':['Tu acceso a Soledad ha sido revocado.','Soledad ha restringido tu acceso de forma permanente.','La proteccion Guardian ha bloqueado tu acceso.'][Math.floor(Math.random()*3)]+' ';
 const payload=()=>({embeds:[new EmbedBuilder().setColor(0xb91c35).setDescription(prefix+reason).setImage('attachment://guardian.png')],files:[{attachment:image,name:'guardian.png'}],allowedMentions:{parse:[]}});
 const log=await client.channels.fetch('1586866983448608969').catch(()=>null);
 if(!log?.isTextBased())throw Error('Canal Guardian no disponible');
 await log.send({...payload(),content:'Usuario: '+user.id+' | Servidor: '+(guild?.id||'prueba')+' | Evidencia: '+evidence.slice(0,700)});
 if(!test){await Promise.allSettled([user.send(payload()),channel?.send(payload())]);}
}
async function sanction(client,user,guild,channel,reason,evidence,actor){
 const r=await db().query('INSERT INTO guardian_user_blacklist(user_id,guild_id,reason,evidence,actor_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING user_id',[user.id,guild.id,reason,evidence,actor]);
 if(r.rowCount)await notify(client,user,guild,channel,reason,evidence).catch(e=>console.error('Guardian notification:',e.message));
}
module.exports={blocked,notify,sanction};
