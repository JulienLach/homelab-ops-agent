import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Faux serveur Ollama en vrai HTTP : on vérifie ce que le backend lui envoie et ce qu'il renvoie
let fakeOllama: Server;
let receivedBody: { model: string; stream: boolean; think: boolean; messages: { role: string; content: string }[] };
let app: import("express").Express;

beforeAll(async () => {
    fakeOllama = createServer((req, res) => {
        let raw = "";
        req.on("data", (chunk) => (raw += chunk));
        req.on("end", () => {
            receivedBody = JSON.parse(raw);
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ message: { role: "assistant", content: "Pong" }, done: true }));
        });
    });
    await new Promise<void>((resolve) => fakeOllama.listen(0, "127.0.0.1", resolve));
    const { port } = fakeOllama.address() as AddressInfo;
    process.env.OLLAMA_URL = `http://127.0.0.1:${port}`;
    // Import après avoir changé l'env : la config est lue au chargement du module
    app = (await import("../app.js")).createApp();
});

afterAll(() => {
    fakeOllama.close();
});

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

        expect(receivedBody.stream).toBe(false);
        expect(receivedBody.think).toBe(false);
        expect(receivedBody.model).toBe("qwen3.5:4b-q4_K_M");
        expect(receivedBody.messages[0]?.role).toBe("system");
        expect(receivedBody.messages[1]).toEqual({ role: "user", content: "Ping" });
    });
});
