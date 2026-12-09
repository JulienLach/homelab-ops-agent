import { Router } from "express";
import { chatRateLimit } from "../middleware/rateLimit.js";
import { validateBody } from "../middleware/validateRequest.js";
import { sendChat } from "../services/chat.service.js";
import { chatRequestSchema } from "../validators/chat.validator.js";

export const chatRouter = Router();

chatRouter.post("/", chatRateLimit, validateBody(chatRequestSchema), async (req, res) => {
    res.json(await sendChat(req.body));
});
