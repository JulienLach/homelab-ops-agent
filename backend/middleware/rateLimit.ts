import { rateLimit } from "express-rate-limit";

const ONE_MINUTE_MS = 60 * 1000;
const API_REQUESTS_PER_MINUTE = 60;

// Le LLM tourne sur CPU : sans limite, quelques requêtes en rafale suffisent à saturer la machine
export const apiRateLimit = rateLimit({
    windowMs: ONE_MINUTE_MS,
    limit: API_REQUESTS_PER_MINUTE,
    standardHeaders: "draft-8",
    legacyHeaders: false,
});
