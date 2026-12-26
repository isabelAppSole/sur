// Cliente compartido. Cargar comandos o usar la IA local nunca requiere credenciales.
let client;
function enabled() {
    return process.env.IA_LOCAL_ONLY !== 'true' && !!process.env.GROQ_API_KEY?.trim();
}

function getClient() {
    if (!enabled()) return null;
    const OpenAI = require('openai');
    return client ??= new OpenAI({
        apiKey: process.env.GROQ_API_KEY.trim(),
        baseURL: 'https://api.groq.com/openai/v1',
        timeout: 25000,
        maxRetries: 0,
    });
}

async function complete(messages, { vision = false, budget = 1800, deep = false, api = getClient() } = {}) {
    if (!api) return null;
    const model = vision ? process.env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b'
        : process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
    const reasoning = model.startsWith('openai/gpt-oss-');
    const response = await api.chat.completions.create({
        model, messages,
        max_completion_tokens: budget + (reasoning || vision ? (deep ? 2400 : 800) : 0),
        ...(reasoning && { reasoning_effort: deep ? 'medium' : 'low', include_reasoning: false }),
    });
    const choice = response?.choices?.[0];
    const text = choice?.message?.content?.trim();
    if (!text) return null;
    return choice.finish_reason === 'length' && budget >= 1000
        ? text + '\n\n*La respuesta alcanzó el límite. Puedes pedirme que continúe.*' : text;
}

// Compatibilidad con los comandos de entretenimiento, traducción y AutoMod.
async function generateAIMessage(prompt, maxTokens = 100) {
    try {
        const limit = Math.min(3900, Math.max(80, maxTokens * 5));
        const answer = await complete([
            { role: 'system', content: 'Entrega solo el resultado solicitado, sin preámbulo. Máximo ' + limit + ' caracteres.' },
            { role: 'user', content: prompt },
        ], { budget: maxTokens });
        return answer && answer.length <= limit ? answer : null;
    } catch {
        return null;
    }
}

module.exports = { complete, enabled, generateAIMessage, get openai() { return getClient(); } };
