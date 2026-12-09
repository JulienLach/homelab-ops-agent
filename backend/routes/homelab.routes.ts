import { Router } from "express";
import createError from "http-errors";
import { z } from "zod";
import { getContainerLogs } from "../services/docker.service.js";
import { getHomelabOverview } from "../services/homelab.service.js";

export const homelabRouter = Router();

// Caractères autorisés par Docker dans un nom de conteneur
const containerNameSchema = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/);

homelabRouter.get("/", async (_req, res) => {
    res.json(await getHomelabOverview());
});

// Logs d'un conteneur pour le tableau de bord : même fonction (et mêmes garde-fous) que l'outil de l'agent
homelabRouter.get("/containers/:name/logs", async (req, res) => {
    const name = containerNameSchema.safeParse(req.params.name);
    if (!name.success) throw createError(400, "Nom de conteneur invalide");
    res.json(await getContainerLogs(name.data));
});
