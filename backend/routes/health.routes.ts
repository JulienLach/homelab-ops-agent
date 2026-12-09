import { Router } from "express";
import { getHealth } from "../services/health.service.js";

export const healthRouter = Router();

// Express 5 transmet tout seul les erreurs async à next() : pas besoin de try/catch
healthRouter.get("/", async (_req, res) => {
    res.json(await getHealth());
});
