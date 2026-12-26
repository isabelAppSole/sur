const { PermissionsBitField } = require('discord.js');
const { randomInt } = require('node:crypto');
const { norm } = require('./store');
const { similar } = require('./knowledge');

const aliases = new Map(Object.entries({
    bienvenida: 'welcomeset', bienvenidas: 'welcomeset', latencia: 'ping', baneos: 'banlist',
    banear: 'moderacion ban', banea: 'moderacion ban', ban: 'moderacion ban', desbanear: 'moderacion unban',
    expulsar: 'kick', expulsa: 'kick', silencia: 'moderacion silenciar', silenciar: 'moderacion silenciar',
    limpiar: 'clear', traduce: 'traductor', traducir: 'traductor', encuesta: 'poll', monedas: 'economy balance',
    abrazo: 'diversion abrazo', besos: 'diversion beso', beso: 'diversion beso', memes: 'meme',
    shipeo: 'ship', help: 'ayuda', ai: 'ia', economia: 'economy', tienda: 'shop',
}));
const groups = [
    [/modera|seguridad|spam|sancion/, ['moderacion', 'automod', 'antiraid', 'slowmode', 'clear']],
    [/juego|diver|jugar|ocio/, ['jugar', 'trivia', 'diversion', 'meme', 'dados']],
    [/moneda|econom/, ['economy', 'shop', 'transferir', 'canjear']],
    [/configura|personaliz/, ['nexus', 'aqui', 'memoria', 'welcomeset', 'language']],
    [/info|estadistic/, ['serverinfo', 'userinfo', 'infobot', 'ping']],
];
const examples = {
    nexus: 'inicio', ia: 'pregunta:¿Qué es una API?', aqui: 'accion:activar', memoria: 'estado',
    welcomeset: 'probar', dados: 'formula:2d6+1', dado: 'lados:6 cantidad:2',
    economy: 'balance', diversion: 'abrazo usuario:@amigo', moderacion: 'ban usuario:@usuario razon:spam',
};

function describe(client, path, follow = '') {
    const [name, sub] = path.split(' ');
    const data = client.commands.get(name)?.data.toJSON();
    if (!data) return null;
    const options = data.options || [];
    const group = sub && options.find(o => o.type === 1 && o.name === sub);
    const schema = group || data;
    const label = '/' + name + (group ? ' ' + sub : '');
    const rows = ['**' + label + '** · ' + schema.description];
    if (data.default_member_permissions != null) {
        const perms = new PermissionsBitField(BigInt(data.default_member_permissions)).toArray();
        rows.push('Permisos predeterminados · ' + (perms.join(', ') || 'Administrador'));
    } else if (/permis/.test(follow)) rows.push('Sin restricción predeterminada. El comando puede comprobar permisos al ejecutarse.');
    if (/permis/.test(follow)) return { text: rows.join('\n'), kind: 'comando', command: path };
    const subcommands = options.filter(o => o.type === 1 || o.type === 2);
    if (!group && subcommands.length) {
        rows.push(...subcommands.map(o => '• `/' + name + ' ' + o.name + '` · ' + o.description));
    } else {
        for (const opt of schema.options || []) {
            const choices = opt.choices?.map(c => c.value).slice(0, 8);
            rows.push('• `' + opt.name + '` ' + (opt.required ? '(obligatorio)' : '(opcional)') + ' · ' + opt.description +
                (choices?.length ? ' · ' + choices.join(' / ') : ''));
        }
    }
    const suggestion = examples[name];
    const params = (schema.options || []).filter(o => o.required)
        .map(o => o.name + ':' + (o.choices?.[0]?.value ?? ({ 6: '@usuario', 7: '#canal', 4: o.min_value ?? 1 }[o.type] ?? 'texto')));
    if (suggestion && (!group || suggestion.split(' ')[0] === sub)) rows.push('Ejemplo · `/' + name + ' ' + suggestion + '`');
    else if (group || !subcommands.length) rows.push('Uso · `' + [label, ...params].join(' ') + '`');
    return { text: rows.join('\n'), command: path, kind: 'comando' };
}

function guide(client, question, previous) {
    const k = norm(question), catalog = client?.commands;
    if (!catalog) return null;
    const follow = /^(y )?(como (lo |la |se )?(uso|utilizo|activo|configuro|funciona|desactivo)|para que sirve|que permisos( necesito| requiere)?|permisos|dame un ejemplo|ejemplo|cuales son sus opciones)$/;
    if (previous && follow.test(k)) return describe(client, previous, k);
    if (/^(y )?(como (lo|la) (uso|activo|configuro)|que permisos necesito)$/.test(k))
        return { text: '¿De qué comando hablamos? Por ejemplo, escribe `/welcomeset`.', kind: 'comando' };
    if (/\b(comandos?|herramientas|funciones)\b/.test(k) && /recom|mejor|util|para |consej/.test(k) && !question.includes('/')) {
        const group = groups.find(([rx]) => rx.test(k));
        if (group || /recom|mejor|util/.test(k)) {
            const picks = (group?.[1] || ['ayuda', 'ia', 'aqui', 'diversion']).filter(name => catalog.has(name));
            if (picks.length) return { kind: 'comando', text: picks.map(name => '**/' + name + '** · ' + catalog.get(name).data.description).join('\n') };
        }
    }
    const requested = question.match(/(?:^|\s)\/([\p{L}\d_-]+)/u)?.[1];
    const words = k.split(' ');
    const direct = words.length === 1 || /^(ayuda|explica|como|para que|que hace|que es el comando|comando|configura|activar|banea|expulsa|silencia|puedes|necesito|quiero|usar|ejecuta|muestrame|info|dame|pon|haz|manda)\b/.test(k);
    if (!requested && !direct && !catalog.has(words[0])) return null;
    if (!requested && /^(como|que|para|quiero|necesito)/.test(k) && !/\bcomando\b/.test(k) &&
        /\b(ia|web|color|imagen|info|role|chat|aqui|memoria)\b/.test(k) && !/(uso|usar|activo|activa|configur|funciona|permisos)/.test(k)) return null;
    const keys = requested ? [requested.toLowerCase()] : words;
    let match;
    for (const word of keys) {
        if (['aqui', 'ia', 'ai', 'web', 'memoria', 'info', 'color', 'imagen', 'ayuda'].includes(word) &&
            !requested && words.length > 1 && !/\b(comando|uso|usar|activa|activo|funciona|configuro|permisos)\b/.test(k)) continue;
        const path = aliases.get(word) || word;
        if (catalog.has(path.split(' ')[0])) { match = path; break; }
    }
    if (!match && (requested || words.length === 1 || /comando|como uso/.test(k))) {
        const likely = requested || words.at(-1);
        const names = [...catalog.keys()].filter(n => similar(n, likely));
        if (names.length === 1) match = names[0];
    }
    if (!match) return requested ? { kind: 'comando', text: 'No encuentro ese comando en este bot. Revisa `/ayuda`.' } : null;
    const root = match.split(' ')[0];
    const sub = catalog.get(root).data.toJSON().options?.find(o => o.type === 1 && words.includes(o.name));
    return describe(client, sub ? root + ' ' + sub.name : match);
}

// Solo operaciones de lectura y juegos. Nunca se interpreta la salida de un modelo como una acción.
function action(ctx, question) {
    const k = norm(question).replace(/^(?:oye |soledad |por favor |puedes |me puedes |podrias )+/, '').replace(/ (plis|por favor)$/, '');
    if (/^(?:ping|latencia|cual es (?:tu |la )?latencia)$/.test(k)) return '🏓 Pong · ' + ctx.client.ws.ping + ' ms';
    if (ctx.guild && /^(?:cuantos (?:miembros|usuarios|somos)(?: hay)?(?: en (?:el|este) servidor)?|miembros|cuantos hay)$/.test(k))
        return 'Hay **' + ctx.guild.memberCount + '** miembros en este servidor.';
    if (/^(?:(?:lanza|tira|lanzar|tirar) (?:una |la )?)?moneda$|^cara o cruz$|^coinflip$/.test(k))
        return randomInt(2) ? '🪙 Cara' : '🪙 Cruz';
    const naturalDice = k.match(/^(?:lanza|tira|lanzar|tirar) (dos|tres|cuatro|cinco|seis|\d{1,2}) dados?(?: de (\d+) caras)?$/);
    if (naturalDice || /^(?:(?:lanza|tira|lanzar|tirar) (?:los |un |el )?)?dados?(?: de \d+ caras)?$/.test(k) ||
        /^(?:(?:lanza|tira|dados) )?\d{1,2}d\d{1,4}$/.test(k)) {
        const formula = k.match(/(\d+)d(\d+)/);
        const numbers = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 };
        const qty = Number(formula?.[1] ?? numbers[naturalDice?.[1]] ?? naturalDice?.[1] ?? 1);
        const sides = Number(formula?.[2] ?? k.match(/de (\d+) caras/)?.[1] ?? 6);
        if (qty < 1 || qty > 20 || sides < 2 || sides > 1000) return 'Prueba entre 1 y 20 dados de 2 a 1000 caras.';
        const rolls = Array.from({ length: qty }, () => randomInt(1, sides + 1));
        return '🎲 **' + qty + 'd' + sides + '** · ' + rolls.join(' + ') + ' = **' + rolls.reduce((a, b) => a + b) + '**';
    }
    const target = question.match(/<@!?(\d+)>/)?.[1];
    const member = ctx.guild?.members?.cache.get(target)?.user || ctx.mentions?.get(target);
    if (/^(?:(?:muestra|muestrame|dame) )?(?:el |mi )?avatar(?: (?:de )?\d+)?$/.test(k)) {
        const user = target ? member : ctx.user;
        return user?.displayAvatarURL ? user.displayAvatarURL({ size: 1024 }) : 'Menciona al usuario cuyo avatar quieres ver.';
    }
    if (/^(?:(?:dale|dame) un abrazo|abrazo|abraza|hug)(?: a)?(?: \d+)?$/.test(k))
        return target && member ? '🤗 <@' + ctx.user.id + '> le da un abrazo a <@' + member.id + '>.' : '🤗 Ven, te mando un abrazo. ¿Cómo va tu día?';
    return null;
}
module.exports = { guide, describe, action };
