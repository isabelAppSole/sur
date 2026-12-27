// Normalize only the instruction prefix, never names, reasons or message bodies.
const verbs={vanea:'banea',banea:'banea',baneame:'banea',bannea:'banea',espulsa:'expulsa',expulza:'expulsa'};

Object.assign(verbs,{silensia:'silencia',silensiar:'silenciar',mutealo:'mutea',desmutealo:'desmutea',desvanea:'desbanea',krea:'crea',creea:'crea',cera:'crea',creame:'crea',créame:'crea',hazme:'haz',ponme:'pon',actiba:'activa',desactiba:'desactiva',fija:'fija',figa:'fija',canbia:'cambia',cambia:'cambia'});

function normalizeInstruction(text){
 if(typeof text!=='string'||text.length>680||/[\r\n]/.test(text))return text;
 let s=text.trim().replace(/^(?:(?:sole|soledad|nexus)[,: ]+|(?:pls|plis|xfa|porfa|por favor)[, ]+|(?:puedes|podrías|podrias)\s+|quiero que\s+)+/iu,'');
 s=s.replace(/^([\p{L}]+)(?=\s)/u,(word)=>Object.hasOwn(verbs,word.toLowerCase())?verbs[word.toLowerCase()]:word);
 s=s.replace(/^(crea|haz|publica)\s+(?:una?\s+)?(?:encuestita|enkuesta|encueta)\b/iu,'$1 una encuesta');
 s=s.replace(/^(fija|ancla)\s+(?:el\s+)?(?:msj|mensajito|mensaje)\b/iu,'$1 mensaje');
 s=s.replace(/^(pon|activa|establece|cambia|desactiva)\s+(?:el\s+)?(?:mod[oó] lent[oó]|slowmode|modo lentito)\b/iu,'$1 modo lento');
 s=s.replace(/^(banea|banear|expulsa|expulsar|silencia|silenciar|mutea|mutear|desmutea|desmutear)\s+(.+?)\s+(por|durante)\s+(\d{1,5})\s*(minutitos?|minuticos?|horitas?|diasitos?|díitas?|mins|hrs)(?=\s|$)/iu,(_,v,t,p,n,u)=>v+' '+t+' '+p+' '+n+' '+(/^h/i.test(u)?'horas':/^d/i.test(u)?'días':'minutos'));
 return s;
}
module.exports={normalizeInstruction};
