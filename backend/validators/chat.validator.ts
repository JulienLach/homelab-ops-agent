import { z } from "zod";

export const MAX_MESSAGE_LENGTH = 4000;
const MAX_HISTORY_MESSAGES = 20; // l'historique est renvoyé à chaque question : on le borne

// Le client n'envoie que des messages "user" / "assistant" : le prompt système est ajouté côté serveur
export const chatRequestSchema = z.object({
    messages: z
        .array(
            z.object({
                role: z.enum(["user", "assistant"]),
                content: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
            }),
        )
        .min(1)
        .max(MAX_HISTORY_MESSAGES),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
