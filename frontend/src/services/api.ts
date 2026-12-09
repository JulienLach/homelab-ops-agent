import type { ChatMessage } from "../interfaces/chat";
import type { HealthStatus } from "../interfaces/health";
import type { HomelabOverview } from "../interfaces/homelab";

// Même origine en dev (proxy Vite) et en prod (nginx) : pas d'URL absolue
const API_URL = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${API_URL}${path}`, { credentials: "include", ...init });
    if (!response.ok) {
        // Le backend renvoie { error } : on affiche son message quand il y en a un
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `API ${path} : HTTP ${response.status}`);
    }
    return (await response.json()) as T;
}

export function getHealth(): Promise<HealthStatus> {
    return request<HealthStatus>("/health");
}

export function getHomelab(): Promise<HomelabOverview> {
    return request<HomelabOverview>("/homelab");
}

export function getContainerLogs(name: string): Promise<{ container: string; logs: string }> {
    return request(`/homelab/containers/${encodeURIComponent(name)}/logs`);
}

// On n'envoie que role + content : toolsUsed est une info d'affichage
export function sendChat(messages: ChatMessage[]): Promise<ChatMessage> {
    return request<ChatMessage>("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: messages.map(({ role, content }) => ({ role, content })) }),
    });
}
