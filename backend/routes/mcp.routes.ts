import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { Router } from "express";
import { env } from "../config/env.js";
import { requireBearerToken } from "../middleware/bearerToken.js";
import { createMcpServer } from "../services/mcp.service.js";

export const mcpRouter = Router();

mcpRouter.use(requireBearerToken(env.MCP_TOKEN));

// Mode sans session (stateless) : un serveur et un transport par requête, réponses JSON simples
mcpRouter.post("/", async (req, res) => {
    const server = createMcpServer();
    const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
        void transport.close();
        void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
});

// Pas de flux SSE ni de session à fermer en mode sans session
mcpRouter.all("/", (_req, res) => {
    res.set("Allow", "POST").status(405).json({ error: "Method not allowed" });
});
