const COOLDOWN_MS = 5 * 60 * 1000;
const cooldowns = new Map();

function checkCooldown(userId, commandName) {
    const key = `${userId}:${commandName}`;
    const now = Date.now();
    const expires = cooldowns.get(key);
    if (expires && now < expires) {
        const remaining = Math.ceil((expires - now) / 1000);
        const mins = Math.floor(remaining / 60);
        const secs = remaining % 60;
        return mins > 0 ? `${mins} min ${secs}s` : `${secs}s`;
    }
    cooldowns.set(key, now + COOLDOWN_MS);
    return null;
}

module.exports = { checkCooldown };
