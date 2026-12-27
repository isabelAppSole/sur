const { createCanvas, loadImage } = require('./graphics');
const axios = require('axios');
const path = require('path');

const BG_PATHS = [
    path.join(__dirname, '../data/ship-bg-1.png'),
    path.join(__dirname, '../data/ship-bg-2.png'),
];

const W = 900;
const H = 480;

/*
 * Coordenadas ajustadas para las dos plantillas
 * Canvas: 900x480
 */
const CONFIGS = [
    {
        // Fondo chicas
        left: {
            cx: 104,
            cy: 245,
            r: 60
        },
        right: {
            cx: 796,
            cy: 245,
            r: 60
        },
        heart: {
            x: 450,
            y: 322
        }
    },

    {
        // Fondo chico + chica
        left: {
            cx: 104,
            cy: 245,
            r: 60
        },
        right: {
            cx: 796,
            cy: 245,
            r: 60
        },
        heart: {
            x: 450,
            y: 322
        }
    }
];

async function fetchAvatar(url) {
    try {
        const response = await axios.get(url, {
            responseType: 'arraybuffer',
            timeout: 8000
        });

        return await loadImage(Buffer.from(response.data));
    } catch {
        return null;
    }
}

function drawCircleAvatar(ctx, img, cx, cy, r) {

    // margen interior para dejar visible el anillo morado
    const avatarRadius = r - 6;

    ctx.save();

    ctx.beginPath();
    ctx.arc(cx, cy, avatarRadius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    if (img) {
        ctx.drawImage(
            img,
            cx - avatarRadius,
            cy - avatarRadius,
            avatarRadius * 2,
            avatarRadius * 2
        );
    } else {
        ctx.fillStyle = '#c084fc';
        ctx.fillRect(
            cx - avatarRadius,
            cy - avatarRadius,
            avatarRadius * 2,
            avatarRadius * 2
        );
    }

    ctx.restore();
}

async function generateShipImage(
    avatar1URL,
    avatar2URL,
    percent
) {

    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    const bgIndex = Math.floor(
        Math.random() * BG_PATHS.length
    );

    const config = CONFIGS[bgIndex];

    try {

        const bg = await loadImage(
            BG_PATHS[bgIndex]
        );

        ctx.drawImage(
            bg,
            0,
            0,
            W,
            H
        );

    } catch {

        const gradient = ctx.createLinearGradient(
            0,
            0,
            W,
            H
        );

        gradient.addColorStop(
            0,
            '#2d1b3d'
        );

        gradient.addColorStop(
            1,
            '#1a0a2e'
        );

        ctx.fillStyle = gradient;
        ctx.fillRect(
            0,
            0,
            W,
            H
        );
    }

    const [avatar1, avatar2] =
        await Promise.all([
            fetchAvatar(avatar1URL),
            fetchAvatar(avatar2URL)
        ]);

    drawCircleAvatar(
        ctx,
        avatar1,
        config.left.cx,
        config.left.cy,
        config.left.r
    );

    drawCircleAvatar(
        ctx,
        avatar2,
        config.right.cx,
        config.right.cy,
        config.right.r
    );

    const text = `${percent}%`;

    ctx.save();

    ctx.font = 'bold 54px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.shadowColor = 'rgba(0,0,0,0.95)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2;

    ctx.fillStyle = '#FFFFFF';

    ctx.fillText(
        text,
        config.heart.x,
        config.heart.y
    );

    ctx.restore();

    return canvas.toBuffer('image/png');
}

module.exports = {
    generateShipImage
};
