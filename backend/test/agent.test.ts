import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sendJson, startFakeServer, type FakeServer } from "./helpers/fakeServer.js";

// Faux Ollama piloté par une file de réponses : on simule le modèle qui demande des outils
let fakeOllama: FakeServer;
let replies: unknown[] = [];
let app: import("express").Express;

const toolCall = (name: string, args: Record<string, unknown> = {}) => ({
    message: { role: "assistant", content: "", tool_calls: [{ function: { name, arguments: args } }] },
});
const answer = (content: string) => ({ message: { role: "assistant", content } });

beforeAll(async () => {
    fakeOllama = await startFakeServer((_req, _body, res) => sendJson(res, replies.shift() ?? toolCall("list_containers")));
    process.env.OLLAMA_URL = fakeOllama.url;
    app = (await import("../app.js")).createApp();
});

beforeEach(() => {
    fakeOllama.requests.length = 0;
    replies = [];
});

afterAll(() => fakeOllama.close());

const ask = (content: string) => request(app).post("/api/chat").send({ messages: [{ role: "user", content }] });

describe("boucle d'agent", () => {
    it("exécute l'outil demandé et renvoie son résultat au modèle", async () => {
        replies = [toolCall("get_system_resources"), answer("Le serveur va bien")];

        const response = await ask("Comment va le serveur ?");

        expect(response.status).toBe(200);
        expect(response.body).toEqual({ role: "assistant", content: "Le serveur va bien", toolsUsed: ["get_system_resources"] });
        const secondCall = fakeOllama.requests[1]?.body as { messages: { role: string; tool_name?: string; content: string }[] };
        const toolMessage = secondCall.messages.at(-1);
        expect(toolMessage?.role).toBe("tool");
        expect(toolMessage?.tool_name).toBe("get_system_resources");
        expect(JSON.parse(toolMessage?.content ?? "{}")).toHaveProperty("cpuCount");
    });

    it("renvoie une erreur au modèle pour un outil hors liste blanche, sans planter", async () => {
        replies = [toolCall("delete_everything"), answer("Je ne peux pas faire ça")];

        const response = await ask("Supprime tout");

        expect(response.status).toBe(200);
        const secondCall = fakeOllama.requests[1]?.body as { messages: { content: string }[] };
        expect(secondCall.messages.at(-1)?.content).toContain("Outil inconnu");
    });

    it("transmet l'erreur d'un outil en panne (Docker injoignable) au modèle", async () => {
        replies = [toolCall("list_containers"), answer("Docker ne répond pas")];

        await ask("Quels conteneurs tournent ?");

        const secondCall = fakeOllama.requests[1]?.body as { messages: { content: string }[] };
        expect(JSON.parse(secondCall.messages.at(-1)?.content ?? "{}")).toHaveProperty("error");
    });

    it("s'arrête après 4 tours d'outils : le dernier appel se fait sans outils", async () => {
        // file vide : le faux modèle demande un outil à chaque fois
        const response = await ask("Boucle infinie ?");

        expect(response.status).toBe(200);
        expect(fakeOllama.requests).toHaveLength(5);
        const lastCall = fakeOllama.requests[4]?.body as { tools: unknown[] };
        expect(lastCall.tools).toEqual([]);
    });
});
