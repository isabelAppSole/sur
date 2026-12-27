const { join } = require('node:path');

// Las tarjetas solo necesitan el motor nativo al dibujar. Un problema de
// plataforma en este componente no debe impedir el login ni registrar el chat.
let renderer;
function graphics() {
    if (renderer) return renderer;
    try {
        const library = require('@napi-rs/canvas');
        for (const style of ['Regular','Bold']) {
            library.GlobalFonts.registerFromPath(join(__dirname,'../fonts/NotoSans-' + style + '.ttf'),'NotoSans');
        }
        renderer = library;
        return renderer;
    } catch {
        throw new Error('Tarjetas no disponibles. Instala las dependencias con npm ci --include=optional y reinicia.');
    }
}

module.exports = {
    createCanvas: (...args) => graphics().createCanvas(...args),
    loadImage: (...args) => graphics().loadImage(...args),
};
