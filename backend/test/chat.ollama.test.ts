import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sendJson, startFakeServer, type FakeServer } from "./helpers/fakeServer.js";

// Faux serveur Ollama en vrai HTTP : on vérifie ce que le backend lui envoie et ce qu'il renvoie
interface OllamaRequest {
    model: string;
    stream: boolean;
    think: boolean;
    messages: { role: string; content: string }[];
}

let fakeOllama: FakeServer;
let app: import("express").Express;

beforeAll(async () => {
    fakeOllama = await startFakeServer((_req, _body, res) =>
        sendJson(res, { message: { role: "assistant", content: "Pong" }, done: true }),
    );
    process.env.OLLAMA_URL = fakeOllama.url;
    // Import après avoir changé l'env : la config est lue au chargement du module
    app = (await import("../app.js")).createApp();
});

afterAll(() => fakeOllama.close());

describe("POST /api/chat · Ollama disponible", () => {
    it("renvoie la réponse du modèle", async () => {
        const response = await request(app)
            .post("/api/chat")
            .send({ messages: [{ role: "user", content: "Ping" }] });

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ role: "assistant", content: "Pong", toolsUsed: [] });
    });

    it("ajoute le prompt système côté serveur, désactive le streaming et la réflexion", async () => {
        await request(app)
            .post("/api/chat")
            .send({ messages: [{ role: "user", content: "Ping" }] });

        const receivedBody = fakeOllama.requests.at(-1)?.body as OllamaRequest;
        expect(receivedBody.stream).toBe(false);
        expect(receivedBody.think).toBe(false);
        expect(receivedBody.model).toBe("qwen3.5:4b-q4_K_M");
        expect(receivedBody.messages[0]?.role).toBe("system");
        expect(receivedBody.messages[1]).toEqual({ role: "user", content: "Ping" });
    });
});
