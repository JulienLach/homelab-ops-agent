import type { HealthStatus } from "../interfaces/health";

// Même origine en dev (proxy Vite) et en prod (nginx) : pas d'URL absolue
const API_URL = "/api";

async function request<T>(path: string): Promise<T> {
    const response = await fetch(`${API_URL}${path}`, { credentials: "include" });
    if (!response.ok) {
        throw new Error(`API ${path} : HTTP ${response.status}`);
    }
    return (await response.json()) as T;
}

export function getHealth(): Promise<HealthStatus> {
    return request<HealthStatus>("/health");
}
