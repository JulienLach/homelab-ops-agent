import { McpServer } from "@modelcontextprotocol/server";
import { AGENT_TOOLS, runTool } from "./agentTools.js";

const SERVER_INFO = { name: "homelab-ops-agent", version: "1.0.0" };

// Expose les outils de l'agent en MCP (pour Hermes) : même liste blanche, mêmes
// fonctions en lecture seule que l'agent local. Une instance par requête (mode sans session)
export function createMcpServer(): McpServer {
    const server = new McpServer(SERVER_INFO);
    for (const [name, tool] of AGENT_TOOLS) {
        server.registerTool(
            name,
            { description: tool.description, inputSchema: tool.input, annotations: { readOnlyHint: true } },
            async (args) => ({ content: [{ type: "text", text: await runTool(name, args) }] }),
        );
    }
    return server;
}
