import { z } from "zod";
import { logger } from "../utils/logger.js";
import { toAgentContainer, toAgentService } from "./agentFormat.js";
import { getContainerLogs, listContainers } from "./docker.service.js";
import { getHomelabServices } from "./hostServices.service.js";
import type { ToolDefinition } from "./ollama.client.js";
import { getSystemResources } from "./system.service.js";

interface AgentTool {
    description: string;
    parameters: Record<string, unknown>;
    run: (args: Record<string, unknown>) => Promise<unknown>;
}

const NO_PARAMETERS = { type: "object", properties: {} };
const containerArgsSchema = z.object({ container: z.string().min(1) });

// Liste blanche : le modèle ne peut appeler QUE ces fonctions, toutes en lecture seule
const TOOLS = new Map<string, AgentTool>([
    [
        "get_system_resources",
        {
            description: "CPU, charge, mémoire, disque et uptime du serveur",
            parameters: NO_PARAMETERS,
            run: () => getSystemResources(),
        },
    ],
    [
        "list_services",
        {
            description: "État des services du homelab (Orca ADE server, Hermes...). running = true : le service fonctionne",
            parameters: NO_PARAMETERS,
            run: async () => (await getHomelabServices()).map(toAgentService),
        },
    ],
    [
        "list_containers",
        {
            description: "Liste des conteneurs Docker. running = true : le conteneur fonctionne normalement",
            parameters: NO_PARAMETERS,
            run: async () => (await listContainers()).map(toAgentContainer),
        },
    ],
    [
        "get_container_logs",
        {
            description: "Dernières lignes de logs d'un conteneur Docker, à partir de son nom exact",
            parameters: {
                type: "object",
                properties: { container: { type: "string", description: "Nom exact du conteneur" } },
                required: ["container"],
            },
            run: (args) => getContainerLogs(containerArgsSchema.parse(args).container),
        },
    ],
]);

export const toolDefinitions: ToolDefinition[] = [...TOOLS].map(([name, tool]) => ({
    type: "function",
    function: { name, description: tool.description, parameters: tool.parameters },
}));

// Toujours une réponse texte pour le modèle, même en cas d'erreur : il peut alors l'expliquer
export async function runTool(name: string, args: Record<string, unknown>): Promise<string> {
    const tool = TOOLS.get(name);
    if (!tool) return JSON.stringify({ error: `Outil inconnu : ${name}` });
    try {
        return JSON.stringify(await tool.run(args));
    } catch (error) {
        logger.warn("Agent tool failed", { tool: name, reason: String(error) });
        return JSON.stringify({ error: error instanceof Error ? error.message : String(error) });
    }
}
