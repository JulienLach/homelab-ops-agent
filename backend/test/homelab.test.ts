import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";

// Docker et le fichier de l'hôte sont injoignables ici (vitest.config.ts)
describe("GET /api/homelab", () => {
    it("répond 200 même si Docker et le fichier d'état de l'hôte manquent", async () => {
        const response = await request(createApp()).get("/api/homelab");

        expect(response.status).toBe(200);
        expect(response.body.containers).toBeNull();
        expect(response.body.services).toEqual([]);
        expect(response.body.system).toHaveProperty("cpuCount");
    });
});
