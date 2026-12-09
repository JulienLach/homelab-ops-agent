import { runTool, toolDefinitions } from "./agentTools.js";
import { ollamaChat, type OllamaMessage, type ToolCall } from "./ollama.client.js";
import type { ChatRequest } from "../validators/chat.validator.js";

// Au-delà, un petit modèle tourne souvent en rond : le dernier tour se fait sans outils
const MAX_TOOL_ROUNDS = 4;
// Budget total de la question, sous le proxy_read_timeout de nginx (120 s)
const AGENT_DEADLINE_MS = 100_000;

const SYSTEM_PROMPT =
    "Tu es Homelab Ops Agent, l'assistant d'un serveur maison sous Debian (mini-PC Hystou). " +
    "Il fait tourner des conteneurs Docker et des services comme Orca ADE server et Hermes. " +
    "Pour toute question sur l'état du serveur (ressources, services, conteneurs, logs), " +
    "appelle d'abord les outils : n'invente jamais un état. Si un outil renvoie une erreur, dis-le. " +
    "Ne déduis rien qui ne soit pas écrit dans les résultats des outils. " +
    "Réponds en français, en texte simple sans Markdown, de façon courte et précise.";

export interface ChatReply {
    role: "assistant";
    content: string;
    toolsUsed: string[];
}

// Boucle d'agent : le modèle demande des outils, le backend les exécute et renvoie les résultats
export async function sendChat({ messages }: ChatRequest): Promise<ChatReply> {
    const deadline = Date.now() + AGENT_DEADLINE_MS;
    const conversation: OllamaMessage[] = [{ role: "system", content: SYSTEM_PROMPT }, ...messages];
    const toolsUsed = new Set<string>();

    for (let round = 0; ; round++) {
        const tools = round < MAX_TOOL_ROUNDS ? toolDefinitions : [];
        const reply = await ollamaChat(conversation, tools, deadline - Date.now());
        if (!reply.tool_calls?.length || tools.length === 0) {
            return { role: "assistant", content: reply.content, toolsUsed: [...toolsUsed] };
        }
        conversation.push(reply);
        conversation.push(...(await runToolCalls(reply.tool_calls, toolsUsed)));
    }
}

async function runToolCalls(calls: ToolCall[], toolsUsed: Set<string>): Promise<OllamaMessage[]> {
    return Promise.all(
        calls.map(async ({ function: { name, arguments: args } }) => {
            toolsUsed.add(name);
            return { role: "tool" as const, tool_name: name, content: await runTool(name, args) };
        }),
    );
}
