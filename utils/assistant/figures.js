const { norm } = require('./store');
const { oneEdit } = require('./server-questions');

// Nombre, ocupación, contexto y formas habituales de preguntar.
const figures = [
    ['Taylor Swift','cantautora estadounidense','Empezó en el country y exploró el pop y el folk. Si te interesa ese cambio, compara Fearless, 1989 y Folklore.','Taylor'],
    ['Shakira','cantautora colombiana','Nació en Barranquilla y combina pop, rock y ritmos latinos. Pies descalzos impulsó su carrera internacional.'],
    ['Karol G','cantante colombiana','Es de Medellín y trabaja principalmente en el reguetón y el pop urbano. Uno de sus álbumes es Mañana será bonito.'],
    ['Bad Bunny','artista puertorriqueño','Su música combina reguetón, trap latino y otros estilos caribeños. También se le conoce como el Conejo Malo.'],
    ['Ariana Grande','cantante y actriz estadounidense','Pasó de la televisión al pop y ha trabajado en teatro musical y cine.','Ariana'],
    ['Michael Jackson','cantante y bailarín estadounidense','Comenzó con los Jackson 5 y popularizó el paso de baile moonwalk.'],
    ['Billie Eilish','cantautora estadounidense','Colabora con su hermano Finneas en la composición y producción de sus discos.','Billie'],
    ['Lady Gaga','cantante y actriz estadounidense','Combina pop y puesta en escena teatral. Protagonizó la película A Star Is Born de 2018.'],
    ['Freddie Mercury','cantante y compositor','Fue el vocalista de Queen, conocido por su presencia en el escenario y su amplitud vocal.'],
    ['Selena Gomez','cantante y actriz estadounidense','Trabajó en televisión desde niña y más tarde combinó la música con la producción audiovisual.'],
    ['Beyoncé','cantante estadounidense','Formó parte del grupo Destiny’s Child antes de iniciar su carrera solista.'],
    ['Rihanna','cantante y empresaria barbadense','Además de su carrera en el pop y el R&B, fundó la marca de cosméticos Fenty Beauty.'],
    ['Lionel Messi','futbolista argentino','Con la selección argentina ganó el Mundial de 2022. Destaca por su regate, visión de juego y capacidad goleadora.','Messi','Leo Messi'],
    ['Cristiano Ronaldo','futbolista portugués','Ha jugado en clubes como Manchester United, Real Madrid y Juventus. Con Portugal ganó la Eurocopa de 2016.','CR7','Cristiano'],
    ['James Rodríguez','futbolista colombiano','Fue el máximo goleador del Mundial de 2014, con seis goles.','James'],
    ['Michael Jordan','baloncestista estadounidense','Ganó seis títulos de la NBA con los Chicago Bulls.','Jordan'],
    ['Serena Williams','tenista estadounidense','Ganó 23 títulos individuales de Grand Slam. También compitió en dobles con su hermana Venus.'],
    ['Gabriel García Márquez','escritor colombiano','Escribió Cien años de soledad, ambientada en Macondo. Recibió el Nobel de Literatura en 1982.','Gabo','García Márquez'],
    ['Jorge Luis Borges','escritor argentino','En cuentos como La biblioteca de Babel exploró el infinito, los laberintos y los límites del conocimiento.','Borges'],
    ['Miguel de Cervantes','escritor español','En Don Quijote de la Mancha exploró la relación entre la ficción y la realidad.','Cervantes'],
    ['Frida Kahlo','pintora mexicana','En sus autorretratos exploró su identidad, el dolor y las tradiciones de México.','Frida'],
    ['Leonardo da Vinci','artista e inventor del Renacimiento','Pintó la Mona Lisa y dejó cuadernos con estudios de anatomía, máquinas y vuelo.','Da Vinci'],
    ['Albert Einstein','físico teórico','Desarrolló las teorías de la relatividad. Recibió el Nobel de Física por su explicación del efecto fotoeléctrico.','Einstein'],
    ['Marie Curie','científica polaca y francesa','Investigó la radiactividad y recibió premios Nobel en Física y Química.','Curie'],
    ['Isaac Newton','matemático y físico inglés','Relacionó el movimiento de los planetas y la caída de los objetos con una misma ley de gravitación.','Newton'],
    ['Charles Darwin','naturalista británico','Propuso la selección natural como mecanismo de evolución. Expuso esta idea en El origen de las especies.','Darwin'],
    ['Nikola Tesla','inventor e ingeniero','Desarrolló motores de inducción y contribuyó a los sistemas eléctricos de corriente alterna.','Tesla'],
    ['Stephen Hawking','físico británico','Estudió los agujeros negros y propuso que pueden emitir radiación por efectos cuánticos.','Hawking'],
    ['Galileo Galilei','astrónomo y físico italiano','Observó cuatro lunas de Júpiter, lo que mostró que no todo gira alrededor de la Tierra.','Galileo'],
    ['Alan Turing','matemático británico','Describió un modelo abstracto de computación y propuso el juego de imitación para discutir la inteligencia de las máquinas.','Turing'],
    ['Ada Lovelace','matemática británica','En sus notas sobre la máquina analítica de Babbage describió un algoritmo para calcular números de Bernoulli.','Lovelace'],
    ['Grace Hopper','pionera de la informática estadounidense','Desarrolló herramientas de programación y participó en la creación de COBOL.','Hopper'],
    ['Linus Torvalds','programador finlandés','Inició el núcleo Linux y creó Git para gestionar cambios en el código.','Linus','Torvalds'],
    ['Tim Berners-Lee','informático británico','Creó la World Wide Web en el CERN para compartir documentos conectados por enlaces.','Berners Lee'],
    ['Guido van Rossum','programador neerlandés','Creó Python, un lenguaje que da mucha importancia a la legibilidad del código.','Guido'],
    ['Sócrates','filósofo griego','Usaba preguntas para examinar las ideas de sus interlocutores. Conocemos su pensamiento a través de otros autores, entre ellos Platón.'],
    ['Platón','filósofo griego','Fundó la Academia de Atenas. La alegoría de la caverna plantea cómo distinguimos la apariencia del conocimiento.'],
    ['Aristóteles','filósofo griego','Estudió lógica, ética y biología. En su ética explica cómo los hábitos contribuyen a formar el carácter.'],
    ['Immanuel Kant','filósofo alemán','Estudió los límites del conocimiento y propuso evaluar si la regla de una acción podría valer para todos.','Kant'],
    ['Friedrich Nietzsche','filósofo alemán','Investigó el origen de los valores morales y cómo cambian a lo largo de la historia.','Nietzsche'],
    ['Simone de Beauvoir','filósofa y escritora francesa','En El segundo sexo examinó cómo la sociedad construye los papeles asignados a las mujeres.','Beauvoir'],
    ['René Descartes','filósofo y matemático francés','Usó la duda metódica para buscar una certeza inicial y contribuyó a la geometría analítica.','Descartes'],
    ['Simón Bolívar','líder independentista sudamericano','Participó en campañas por la independencia de varios países de América del Sur e impulsó la Gran Colombia.','Bolívar'],
    ['Nelson Mandela','dirigente sudafricano','Luchó contra el apartheid y fue elegido presidente de Sudáfrica en 1994.','Mandela'],
    ['Cleopatra VII','reina de Egipto','Gobernó durante la expansión del poder romano en el Mediterráneo. Pertenecía a la dinastía ptolemaica.','Cleopatra'],
    ['MrBeast','creador de contenido estadounidense','Se llama Jimmy Donaldson y es conocido por sus videos de retos y concursos de gran escala.','Mr Beast'],
].map(([name,role,detail,...aliases])=>({name,role,detail,keys:[name,...aliases].map(norm)}));

function closeName(a,b) {
    if (a===b) return true;
    const x=a.split(' '), y=b.split(' ');
    if (x.length!==y.length || a.length<5) return false;
    const changes=x.filter((word,i)=>word!==y[i]);
    return changes.length===1 && x.every((word,i)=>word===y[i] || (word.length>=4 && oneEdit(word,y[i])));
}
function lookup(name) {
    const exact=figures.filter(f=>f.keys.includes(name));
    if (exact.length) return exact;
    return figures.filter(f=>f.keys.some(k=>closeName(name,k)));
}
module.exports={lookup,closeName};
