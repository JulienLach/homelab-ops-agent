import createError from "http-errors";
import { z } from "zod";
import { env } from "../config/env.js";
import type { ChatRequest } from "../validators/chat.validator.js";
import { logger } from "../utils/logger.js";

// Hermes peut enchaîner plusieurs outils (terminal, web...) avant de répondre : délai large.
// Reste sous le proxy_read_timeout de nginx (300 s) pour que l'erreur vienne d'ici, lisible
const HERMES_TIMEOUT_MS = 280_000;
const HERMES_MODEL = "hermes-agent"; // nom par défaut annoncé par l'API de Hermes

// Réponse de POST /v1/chat/completions (format OpenAI) : API externe, donc validée
const completionSchema = z.object({
    choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
});

export function isHermesEnabled(): boolean {
    return Boolean(env.HERMES_API_URL && env.HERMES_API_KEY);
}

// Relais sans état : l'historique vient du navigateur, la clé d'API reste côté serveur.
// Pas de prompt système ajouté : Hermes garde sa propre personnalité et tous ses outils
export async function sendHermesChat(request: ChatRequest): Promise<{ role: "assistant"; content: string }> {
    if (!env.HERMES_API_URL || !env.HERMES_API_KEY) throw createError(404, "Chat Hermes désactivé");
    const response = await postCompletion(env.HERMES_API_URL, env.HERMES_API_KEY, request);
    if (!response.ok) {
        logger.warn("Hermes chat failed", { status: response.status });
        throw hermesUnavailable();
    }
    const completion = completionSchema.parse(await response.json());
    return { role: "assistant", content: completion.choices[0]?.message.content ?? "" };
}

async function postCompletion(baseUrl: string, apiKey: string, request: ChatRequest): Promise<Response> {
    try {
        return await fetch(`${baseUrl}/v1/chat/completions`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({ model: HERMES_MODEL, messages: request.messages, stream: false }),
            signal: AbortSignal.timeout(HERMES_TIMEOUT_MS),
        });
    } catch (error) {
        logger.warn("Hermes unreachable", { error: error instanceof Error ? error.message : String(error) });
        throw hermesUnavailable();
    }
}

// expose: true, car http-errors masque par défaut le message des erreurs 5xx
function hermesUnavailable() {
    return createError(503, "Hermes injoignable ou en erreur", { expose: true });
}
