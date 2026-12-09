import { z } from "zod";

// Variables d'environnement validées au démarrage : l'app refuse de démarrer si la config est invalide
const envSchema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),
    LOG_LEVEL: z.enum(["error", "warn", "info", "debug"]).default("info"),
    OLLAMA_URL: z.url().default("http://localhost:11434"),
    OLLAMA_MODEL: z.string().min(1).default("llama3.2:3b"),
    // Vide = Sentry désactivé (dev local, CI)
    SENTRY_DSN: z
        .string()
        .optional()
        .transform((value) => value || undefined),
});

export const env = envSchema.parse(process.env);
