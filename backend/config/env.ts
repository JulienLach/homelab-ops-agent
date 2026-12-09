import { z } from "zod";

// Variables d'environnement validées au démarrage : l'app refuse de démarrer si la config est invalide
const envSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),
    LOG_LEVEL: z.enum(["error", "warn", "info", "debug"]).default("info"),
    OLLAMA_URL: z.url().default("http://localhost:11434"),
    OLLAMA_MODEL: z.string().min(1).default("qwen3.5:4b-q4_K_M"),
    // Proxy Docker en lecture seule
    DOCKER_PROXY_URL: z.url().default("http://localhost:2375"),
    // JSON écrit par le timer systemd de l'hôte (scripts/host-status.sh)
    HOST_STATUS_FILE: z.string().min(1).default("/host-status/services.json"),
    // "Nom=url,Nom=url" : services à sonder en HTTP (ex : Orca ADE server=http://host.docker.internal:6768)
    HTTP_CHECKS: z
        .string()
        .default("")
        .transform(parseHttpChecks)
        .pipe(z.array(z.object({ name: z.string().min(1), url: z.url() }))),
    // Jeton attendu par /api/mcp (Hermes). Vide = serveur MCP désactivé
    MCP_TOKEN: z
        .string()
        .optional()
        .transform((value) => value || undefined),
    // API compatible OpenAI de Hermes (sur l'hôte). Vide = chat Hermes désactivé
    HERMES_API_URL: z
        .url()
        .optional()
        .or(z.literal("").transform(() => undefined)),
    HERMES_API_KEY: z
        .string()
        .optional()
        .transform((value) => value || undefined),
    // DSN du projet backend dans GlitchTip. Vide = suivi d'erreurs désactivé (dev local, CI)
    GLITCHTIP_DSN: z
        .string()
        .optional()
        .transform((value) => value || undefined),
});

function parseHttpChecks(raw: string): { name: string; url: string }[] {
    return raw
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry) => {
            const separator = entry.indexOf("=");
            return { name: entry.slice(0, separator).trim(), url: entry.slice(separator + 1).trim() };
        });
}

export const env = envSchema.parse(process.env);
