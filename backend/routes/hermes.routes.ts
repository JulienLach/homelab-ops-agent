import { Router } from "express";
import { chatRateLimit } from "../middleware/rateLimit.js";
import { validateBody } from "../middleware/validateRequest.js";
import { sendHermesChat } from "../services/hermes.service.js";
import { chatRequestSchema } from "../validators/chat.validator.js";

export const hermesRouter = Router();

// Même format et mêmes limites que le chat de l'agent local
hermesRouter.post("/chat", chatRateLimit, validateBody(chatRequestSchema), async (req, res) => {
    res.json(await sendHermesChat(req.body));
});
