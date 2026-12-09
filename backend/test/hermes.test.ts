import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sendJson, startFakeServer, type FakeServer } from "./helpers/fakeServer.js";

// Faux serveur Hermes (API compatible OpenAI) en vrai HTTP
let fakeHermes: FakeServer;
let app: import("express").Express;
let failNext = false;

beforeAll(async () => {
    fakeHermes = await startFakeServer((_req, _body, res) => {
        if (failNext) {
            failNext = false;
            res.statusCode = 500;
            res.end();
            return;
        }
        sendJson(res, { choices: [{ message: { role: "assistant", content: "Bonjour, ici Hermes" } }] });
    });
    process.env.HERMES_API_URL = fakeHermes.url;
    process.env.HERMES_API_KEY = "test-key";
    // Import après avoir changé l'env : la config est lue au chargement du module
    app = (await import("../app.js")).createApp();
});

afterAll(() => {
    delete process.env.HERMES_API_URL;
    delete process.env.HERMES_API_KEY;
    return fakeHermes.close();
});

describe("POST /api/hermes/chat · Hermes configuré", () => {
    it("relaie la conversation avec la clé et renvoie la réponse", async () => {
        const response = await request(app)
            .post("/api/hermes/chat")
            .send({ messages: [{ role: "user", content: "Salut" }] });

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ role: "assistant", content: "Bonjour, ici Hermes" });
        const sent = fakeHermes.requests.at(-1);
        expect(sent?.url).toBe("/v1/chat/completions");
        expect(sent?.headers.authorization).toBe("Bearer test-key");
        expect(sent?.body).toEqual({ model: "hermes-agent", messages: [{ role: "user", content: "Salut" }], stream: false });
    });

    it("répond 503 avec un message lisible si Hermes est en erreur", async () => {
        failNext = true;
        const response = await request(app)
            .post("/api/hermes/chat")
            .send({ messages: [{ role: "user", content: "Salut" }] });

        expect(response.status).toBe(503);
        expect(response.body.error).toBe("Hermes injoignable ou en erreur");
    });

    it("refuse une requête invalide sans appeler Hermes", async () => {
        const before = fakeHermes.requests.length;
        const response = await request(app).post("/api/hermes/chat").send({ messages: [] });
        expect(response.status).toBe(400);
        expect(fakeHermes.requests.length).toBe(before);
    });

    it("annonce Hermes comme activé dans /api/health", async () => {
        const response = await request(app).get("/api/health");
        expect(response.body.hermes).toEqual({ enabled: true });
    });
});
