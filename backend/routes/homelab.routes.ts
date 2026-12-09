import { Router } from "express";
import { getHomelabOverview } from "../services/homelab.service.js";

export const homelabRouter = Router();

homelabRouter.get("/", async (_req, res) => {
    res.json(await getHomelabOverview());
});
