import { z } from "zod";
import { env } from "../config/env.js";
import { isHermesEnabled } from "./hermes.service.js";

const OLLAMA_TIMEOUT_MS = 2000;

// Réponse de GET /api/tags d'Ollama : API externe, donc validée
const ollamaTagsSchema = z.object({
    models: z.array(z.object({ name: z.string() })),
});

export interface OllamaStatus {
    reachable: boolean;
    model: string;
    modelReady: boolean; // false = lancer `ollama pull <model>` (voir docs/runbook.md)
}

export interface HealthStatus {
    status: "ok";
    ollama: OllamaStatus;
    hermes: { enabled: boolean }; // le front n'affiche l'onglet Hermes que s'il est configuré
}

export async function getHealth(): Promise<HealthStatus> {
    return { status: "ok", ollama: await checkOllama(), hermes: { enabled: isHermesEnabled() } };
}

async function checkOllama(): Promise<OllamaStatus> {
    const unreachable = { reachable: false, model: env.OLLAMA_MODEL, modelReady: false };
    try {
        const response = await fetch(`${env.OLLAMA_URL}/api/tags`, {
            signal: AbortSignal.timeout(OLLAMA_TIMEOUT_MS),
        });
        if (!response.ok) return unreachable;
        const { models } = ollamaTagsSchema.parse(await response.json());
        const modelReady = models.some((model) => model.name === env.OLLAMA_MODEL);
        return { reachable: true, model: env.OLLAMA_MODEL, modelReady };
    } catch {
        return unreachable;
    }
}
