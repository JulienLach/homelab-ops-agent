import { z } from "zod";

// Même limite que le backend (qui fait foi) : on prévient l'utilisateur avant d'envoyer
const MAX_MESSAGE_LENGTH = 4000;

export const chatInputSchema = z
    .string()
    .trim()
    .min(1, "Écris une question")
    .max(MAX_MESSAGE_LENGTH, `${MAX_MESSAGE_LENGTH} caractères maximum`);
