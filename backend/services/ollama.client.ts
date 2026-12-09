import createError from "http-errors";
import { z } from "zod";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

const toolCallSchema = z.object({
    function: z.object({
        name: z.string(),
        // Un petit modèle peut produire des arguments mal formés : on retombe sur {}
        arguments: z.record(z.string(), z.unknown()).catch({}),
    }),
});

// Réponse de POST /api/chat d'Ollama (stream: false) : API externe, donc validée
const ollamaChatResponseSchema = z.object({
    message: z.object({
        role: z.literal("assistant"),
        content: z.string(),
        tool_calls: z.array(toolCallSchema).optional(),
    }),
});

export type ToolCall = z.infer<typeof toolCallSchema>;
export type AssistantMessage = z.infer<typeof ollamaChatResponseSchema>["message"];

export type OllamaMessage =
    | { role: "system" | "user"; content: string }
    | AssistantMessage
    | { role: "tool"; tool_name: string; content: string };

export interface ToolDefinition {
    type: "function";
    function: { name: string; description: string; parameters: Record<string, unknown> };
}

export async function ollamaChat(
    messages: OllamaMessage[],
    tools: ToolDefinition[],
    timeoutMs: number,
): Promise<AssistantMessage> {
    if (timeoutMs <= 0) throw modelUnavailable();
    // think: false : les modèles "thinking" (Qwen 3.5...) réfléchissent par défaut, des centaines de tokens
    // en plus à chaque tour : trop lent sur CPU. Sans effet sur un modèle qui ne sait pas réfléchir.
    const body = { model: env.OLLAMA_MODEL, messages, tools, stream: false, think: false };
    const response = await postChat(body, timeoutMs);
    if (!response.ok) {
        logger.warn("Ollama chat failed", { status: response.status });
        throw modelUnavailable();
    }
    return ollamaChatResponseSchema.parse(await response.json()).message;
}

async function postChat(body: unknown, timeoutMs: number): Promise<Response> {
    try {
        return await fetch(`${env.OLLAMA_URL}/api/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(timeoutMs),
        });
    } catch (error) {
        logger.warn("Ollama unreachable or timed out", { reason: String(error) });
        throw modelUnavailable();
    }
}

// 503 "attendue" (Ollama éteint, trop lent) : message montré à l'utilisateur, pas une 500 générique
function modelUnavailable() {
    return createError(503, "Le modèle est indisponible ou trop lent, réessaie dans un instant", {
        expose: true,
    });
}
