const {InputError}=require('../assistant/store');
const colors={rojo:0xed4245,azul:0x3498db,verde:0x57f287,amarillo:0xfee75c,morado:0x9b59b6,violeta:0x9b59b6,rosa:0xeb459e,negro:0x010101,blanco:0xffffff,naranja:0xe67e22,gris:0x95a5a6};
const aliases={rojito:'rojo',rojita:'rojo',azulito:'azul',verdecito:'verde',amarillito:'amarillo',moradito:'morado',rosita:'rosa',negrito:'negro',blanquito:'blanco',naranjita:'naranja',grisito:'gris',rogo:'rojo',asul:'azul',berde:'verde',amariyo:'amarillo'};
function parseColor(value){
 const c=norm(value);
 if(/^#[0-9a-f]{3}$/.test(c))return parseInt(c.slice(1).split('').map(x=>x+x).join(''),16);
 if(/^#[0-9a-f]{6}$/.test(c))return parseInt(c.slice(1),16);
 if(/^#([0-9a-f])\1{4}$/.test(c))throw new InputError('El código '+c+' tiene cinco dígitos. ¿Quisiste decir '+c+c[1]+'? Repite la solicitud con ese código.');
 if(c.startsWith('#'))throw new InputError('Usa un hexadecimal de 3 o 6 dígitos, por ejemplo #FFF o #FF0000.');
 const key=aliases[c]||c;
 if(!Object.hasOwn(colors,key))throw new InputError('No reconocí ese color. Usa un nombre o código hexadecimal.');
 return colors[key];
}
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function parseRole(text){
 const raw=text.trim().replace(/^(?:(?:soledad|nexus)[,: ]+|por favor[ ,]+|puedes |podrías |quiero que )+/iu,'').replace(/[.!?]+$/,'');
 if(raw.length>500||/[\r\n]/.test(raw))return null;
 const m=raw.match(/^(?:crea|crear|creame|créame|cr[eé]a|creea|cera|krea|creaeme|haz|h[aá]zme|genera|añade|agrega)\s+(?:(?:un|el|nuevo)\s+)*(?:rol|roll|rrol|rolito|rolesito|rolecito)\s+(?:(?:con\s+)?nombre\s+|llamad[oa]\s+|que se llame\s+)?(.+)$/iu);
 if(!m)return null;
 let rest=m[1],reference=null,side=null,color=0;
 let leadingColor=false;
 const pos=rest.match(/\s+(?:y\s+)?(?:(?:ponlo|ponelo|col[oó]calo|ub[ií]calo|dejalo|déjalo|ponle)\s+)?(encima|ensima|arriba|arribita|debajo|devajo|abajo|abajito)\s+(?:del|de)\s+(?:rol\s+)?(.+)$/iu);
 if(pos){side=/^(encima|ensima|arriba|arribita)$/i.test(pos[1])?'above':'below';reference=pos[2].trim();rest=rest.slice(0,pos.index);}
 const leading=rest.match(/^(?:(?:de\s+)?color\s+)?([\w#áéíóú]+)\s+(?:llamad[oa]|que se llame|con nombre)\s+(.+)$/iu);
 if(leading){color=parseColor(leading[1]);rest=leading[2];leadingColor=true;}
 const col=rest.match(/\s+(?:y\s+)?(?:(?:ponle|ponele|dale|p[oó]nlo|pintalo)\s+)?(?:(?:de|con)\s+)?(?:color|kolor|clor|colorcito|colr)\s+([\w#áéíóú]+)$/iu);
 if(col){const parsed=parseColor(col[1]);if(leadingColor&&parsed!==color)throw new InputError('Indica un solo color para el rol.');color=parsed;rest=rest.slice(0,col.index);}
 if(/\s(?:y\s+)?(?:ponle|ponlo|color|encima|debajo|permisos|administrador)\s/i.test(rest))throw new InputError('No entendí todos los detalles del rol. Indica nombre, color y posición.');
 const name=rest.trim().replace(/^["«]|["»]$/g,'');
 if(!name||name.length>100||/[@<>]/.test(name))throw new InputError('Indica un nombre de rol válido.');
 return {type:'roleCreate',name,color,reference,side,label:'Crear rol '+name+' · color #'+color.toString(16).padStart(6,'0')+(reference?' · '+(side==='above'?'encima de ':'debajo de ')+reference:' · posición inferior')};
}
async function validateRole(guild,member,me,plan){
 if(!member.permissions.has('ManageRoles')||!me.permissions.has('ManageRoles'))throw new InputError('Ambos necesitamos Gestionar roles.');
 const roles=await guild.roles.fetch();
 if(roles.some(r=>norm(r.name)===norm(plan.name)))throw new InputError('Ya existe un rol con ese nombre.');
 if(!plan.reference)return null;
 const id=plan.reference.match(/^<@&(\d{17,20})>$/)?.[1];
 const matches=roles.filter(r=>id?r.id===id:norm(r.name)===norm(plan.reference));
 if(matches.size!==1)throw new InputError('No encontré un único rol de referencia. Usa su nombre exacto o mención.');
 const role=matches.first();
 if(role.id===guild.id||role.managed||me.roles.highest.comparePositionTo(role)<=0||(member.id!==guild.ownerId&&member.roles.highest.comparePositionTo(role)<=0))throw new InputError('Esa posición está fuera de nuestra jerarquía.');
 if(plan.referenceId&&plan.referenceId!==role.id)throw new InputError('El rol de referencia cambió. Solicita otra acción.');
 if(plan.side==='above'&&(role.position+1>=me.roles.highest.position||(member.id!==guild.ownerId&&role.position+1>=member.roles.highest.position)))throw new InputError('No puedo colocar el rol tan alto.');
 plan.referenceId=role.id;
 return role;
}
async function executeRole(guild,member,me,plan,reason){
 const ref=await validateRole(guild,member,me,plan);
 const role=await guild.roles.create({name:plan.name,color:plan.color,permissions:[],reason});
 if(ref){try{const fresh=await guild.roles.fetch(ref.id);if(!fresh||me.roles.highest.comparePositionTo(fresh)<=0||(member.id!==guild.ownerId&&member.roles.highest.comparePositionTo(fresh)<=0))throw Error('hierarchy');await role.setPosition(Math.max(1,fresh.position+(plan.side==='above'?1:0)),{reason});}catch{await role.delete('Nexus: revertir creación sin posición').catch(()=>{});throw new InputError('No pude completar la posición solicitada; intenté revertir la creación.');}}
 return role;
}
module.exports={parseRole,parseColor,validateRole,executeRole};
