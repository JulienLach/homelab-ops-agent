import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../app.js";

const app = createApp();

describe("GET /api/health", () => {
    it("répond 200 et signale Ollama injoignable sans planter", async () => {
        const response = await request(app).get("/api/health");

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            status: "ok",
            ollama: { reachable: false, model: "qwen3.5:4b-q4_K_M", modelReady: false },
            hermes: { enabled: false }, // HERMES_API_URL absent en test
        });
    });

    it("pose les headers de sécurité", async () => {
        const response = await request(app).get("/api/health");

        expect(response.headers["x-content-type-options"]).toBe("nosniff");
        expect(response.headers["x-powered-by"]).toBeUndefined();
    });
});

describe("route inconnue", () => {
    it("répond 404 en JSON", async () => {
        const response = await request(app).get("/api/does-not-exist");

        expect(response.status).toBe(404);
        expect(response.body).toEqual({ error: "Route not found" });
    });
});
