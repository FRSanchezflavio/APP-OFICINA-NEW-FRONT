const express = require('express');
const router = express.Router();
const OpenAI = require('openai').default;
const authMiddleware = require('./auth').authMiddleware || require('./auth');

// POST /api/ia-github/chat
// body: { mensajes: [{role, content}, ...], modelo?: string }
router.post('/chat', authMiddleware, async (req, res) => {
    try {
        const { mensajes, modelo } = req.body;
        if (!mensajes || !Array.isArray(mensajes)) return res.status(400).json({ error: 'Se requiere array mensajes' });

        const token = process.env.GITHUB_TOKEN;
        if (!token) return res.status(500).json({ error: 'GITHUB_TOKEN no configurado en el servidor' });

        const endpoint = 'https://models.github.ai/inference';
        const defaultModel = 'openai/gpt-5-mini';
        const model = modelo || defaultModel;
        const temperature = typeof req.body.temperature === 'number' ? req.body.temperature : 0.7;
        const top_p = typeof req.body.top_p === 'number' ? req.body.top_p : 1;

        const client = new OpenAI({ baseURL: endpoint, apiKey: token });

        const response = await client.chat.completions.create({
            model: model,
            messages: mensajes,
            temperature,
            top_p
        });

        const contenido = response?.choices?.[0]?.message?.content || null;
        res.json({ contenido, modelo: model });
    } catch (e) {
        console.error('❌ Error en /api/ia-github/chat:', e);
        res.status(500).json({ error: e.message });
    }
});

module.exports = router;

// POST /api/ia-github/chat-phi
// Forzar uso de Microsoft Phi-4 (modelo: microsoft/Phi-4)
// body: { mensajes: [{role, content}, ...], temperature?: number, top_p?: number, max_tokens?: number }
router.post('/chat-phi', authMiddleware, async (req, res) => {
    try {
        const { mensajes } = req.body;
        if (!mensajes || !Array.isArray(mensajes)) return res.status(400).json({ error: 'Se requiere array mensajes' });

        const token = process.env.GITHUB_TOKEN;
        if (!token) return res.status(500).json({ error: 'GITHUB_TOKEN no configurado en el servidor' });

        const endpoint = 'https://models.github.ai/inference';
        const model = 'microsoft/Phi-4';
        const temperature = typeof req.body.temperature === 'number' ? req.body.temperature : 0.8;
        const top_p = typeof req.body.top_p === 'number' ? req.body.top_p : 0.1;
        const max_tokens_requested = typeof req.body.max_tokens === 'number' ? req.body.max_tokens : 2048;

        // Estimación simple de tokens para el prompt (1 token ≈ 4 caracteres)
        const estimateTokensFromText = (text) => {
            if (!text) return 0;
            return Math.max(1, Math.ceil(String(text).length / 4));
        };

        const MODEL_MAX_CONTEXT = 16384; // límite conocido para Phi-4 (ajustable)
        // Calcular tokens estimados en los mensajes
        const promptText = (mensajes || []).map(m => String(m.content || '')).join('\n');
        const prompt_tokens_est = estimateTokensFromText(promptText);

        // Tokens disponibles para la completación
        let max_tokens = max_tokens_requested;
        const allowed_for_completion = MODEL_MAX_CONTEXT - prompt_tokens_est;
        if (allowed_for_completion <= 0) {
            return res.status(400).json({ error: 'Los mensajes son demasiado largos para el modelo (exceden la ventana de contexto).' , prompt_tokens_est, model_max: MODEL_MAX_CONTEXT });
        }
        if (max_tokens > allowed_for_completion) {
            // Ajustar el max_tokens para no exceder la ventana del modelo
            max_tokens = allowed_for_completion;
        }

        const client = new OpenAI({ baseURL: endpoint, apiKey: token });

        const response = await client.chat.completions.create({
            model,
            messages: mensajes,
            temperature,
            top_p,
            max_tokens
        });

        const contenido = response?.choices?.[0]?.message?.content || null;
        res.json({ contenido, modelo: model, prompt_tokens_est, max_tokens_requested, max_tokens_used: max_tokens, model_max_context: MODEL_MAX_CONTEXT });
    } catch (e) {
        console.error('❌ Error en /api/ia-github/chat-phi:', e);
        res.status(500).json({ error: e.message });
    }
});

// POST /api/ia-github/chat-phi/tokens
// body: { mensajes: [{role, content}, ...] }
// Devuelve: { estimated_tokens, max_context_tokens, remaining_tokens, details }
router.post('/chat-phi/tokens', authMiddleware, async (req, res) => {
    try {
        const { mensajes } = req.body;
        if (!mensajes || !Array.isArray(mensajes)) return res.status(400).json({ error: 'Se requiere array mensajes' });

        // Context window known for Phi-4 deployments puede variar; aquí asumimos 16000
        const MAX_CONTEXT = 16000;

        // Estimación simple: 1 token ≈ 4 caracteres. Mejor usar tokenizer específico si está disponible.
        const estimateTokensFromText = (text) => {
            if (!text) return 0;
            return Math.max(1, Math.ceil(text.length / 4));
        };

        const detalles = [];
        let totalTokens = 0;
        for (const m of mensajes) {
            const role = String(m.role || 'user');
            const content = String(m.content || '');
            const t = estimateTokensFromText(content);
            detalles.push({ role, text_length: content.length, estimated_tokens: t });
            totalTokens += t;
        }

        const remaining = Math.max(0, MAX_CONTEXT - totalTokens);

        res.json({ estimated_tokens: totalTokens, max_context_tokens: MAX_CONTEXT, remaining_tokens: remaining, details: detalles });
    } catch (e) {
        console.error('Error en /api/ia-github/chat-phi/tokens:', e);
        res.status(500).json({ error: e.message });
    }
});
