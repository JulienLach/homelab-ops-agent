import express from "express";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { requireBearerToken } from "../middleware/bearerToken.js";

const TOKEN = "test-token";
const MCP_HEADERS = {
    Accept: "application/json, text/event-stream",
    "Content-Type": "application/json",
    "MCP-Protocol-Version": "2025-06-18",
};

let app: express.Express;

beforeAll(async () => {
    process.env.MCP_TOKEN = TOKEN;
    // Import après avoir changé l'env : la config est lue au chargement du module
    app = (await import("../app.js")).createApp();
});

function rpc(method: string, params: Record<string, unknown> = {}, token = TOKEN) {
    return request(app)
        .post("/api/mcp")
        .set(MCP_HEADERS)
        .set("Authorization", `Bearer ${token}`)
        .send({ jsonrpc: "2.0", id: 1, method, params });
}

describe("POST /api/mcp · authentification", () => {
    it("refuse une requête sans jeton", async () => {
        const response = await request(app).post("/api/mcp").set(MCP_HEADERS).send({});
        expect(response.status).toBe(401);
    });

    it("refuse un mauvais jeton", async () => {
        const response = await rpc("tools/list", {}, "wrong-token");
        expect(response.status).toBe(401);
    });

    it("désactive la route quand aucun jeton n'est configuré", async () => {
        const disabled = express().use(requireBearerToken(undefined), (_req, res) => {
            res.send("ok");
        });
        disabled.use((error: { status: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
            res.sendStatus(error.status);
        });
        const response = await request(disabled).get("/").set("Authorization", "Bearer x");
        expect(response.status).toBe(404);
    });
});

describe("POST /api/mcp · protocole", () => {
    it("répond à l'initialisation", async () => {
        const response = await rpc("initialize", {
            protocolVersion: "2025-06-18",
            capabilities: {},
            clientInfo: { name: "test", version: "1.0.0" },
        });
        expect(response.status).toBe(200);
        expect(response.body.result.serverInfo.name).toBe("homelab-ops-agent");
    });

    it("liste les 4 outils de l'agent, tous en lecture seule", async () => {
        const response = await rpc("tools/list");
        const tools = response.body.result.tools as { name: string; annotations: { readOnlyHint: boolean } }[];
        expect(tools.map((tool) => tool.name).sort()).toEqual([
            "get_container_logs",
            "get_system_resources",
            "list_containers",
            "list_services",
        ]);
        expect(tools.every((tool) => tool.annotations.readOnlyHint)).toBe(true);
    });

    it("renvoie l'erreur d'un outil en texte, sans faire planter la requête", async () => {
        // vitest.config.ts : le proxy Docker pointe vers un port fermé
        const response = await rpc("tools/call", { name: "list_containers", arguments: {} });
        expect(response.status).toBe(200);
        expect(JSON.parse(response.body.result.content[0].text)).toHaveProperty("error");
    });

    it("refuse un appel sans l'argument obligatoire", async () => {
        const response = await rpc("tools/call", { name: "get_container_logs", arguments: {} });
        expect(response.body.result.isError).toBe(true);
    });

    it("refuse GET : pas de session ni de flux en mode sans session", async () => {
        const response = await request(app).get("/api/mcp").set("Authorization", `Bearer ${TOKEN}`);
        expect(response.status).toBe(405);
    });
});
