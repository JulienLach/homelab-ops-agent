import createError from "http-errors";
import { z } from "zod";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import type { ChatRequest } from "../validators/chat.validator.js";

// Sous le proxy_read_timeout de nginx (120 s) : c'est le backend qui répond l'erreur, pas nginx
const OLLAMA_CHAT_TIMEOUT_MS = 90_000;

const SYSTEM_PROMPT =
    "Tu es Homelab Ops Agent, l'assistant d'un serveur maison sous Debian. " +
    "Réponds en français, de façon courte et précise. Si tu ne sais pas, dis-le.";

// Réponse de POST /api/chat d'Ollama (stream: false) : API externe, donc validée
const ollamaChatResponseSchema = z.object({
    message: z.object({ role: z.literal("assistant"), content: z.string() }),
});

export interface ChatReply {
    role: "assistant";
    content: string;
}

export async function sendChat({ messages }: ChatRequest): Promise<ChatReply> {
    const response = await callOllama([{ role: "system", content: SYSTEM_PROMPT }, ...messages]);
    if (!response.ok) {
        logger.warn("Ollama chat failed", { status: response.status });
        throw modelUnavailable();
    }
    const { message } = ollamaChatResponseSchema.parse(await response.json());
    return { role: "assistant", content: message.content };
}

async function callOllama(messages: { role: string; content: string }[]): Promise<Response> {
    try {
        return await fetch(`${env.OLLAMA_URL}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ model: env.OLLAMA_MODEL, messages, stream: false }),
            signal: AbortSignal.timeout(OLLAMA_CHAT_TIMEOUT_MS),
        });
    } catch (error) {
        logger.warn("Ollama unreachable or timed out", { reason: String(error) });
        throw modelUnavailable();
    }
}

// 503 "attendu" (Ollama éteint, trop lent) : message montré à l'utilisateur, pas une 500 générique
function modelUnavailable() {
    return createError(503, "Le modèle est indisponible ou trop lent, réessaie dans un instant", {
        expose: true,
    });
}
