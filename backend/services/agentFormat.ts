import type { ContainerSummary } from "./docker.service.js";
import type { HomelabService } from "./hostServices.service.js";

// Un modèle de 3B interprète mal les données brutes (ex : "Up About an hour" lu comme un vieux log,
// `http: null` lu comme "inaccessible"). On lui donne des champs explicites, sans détail interne.

export interface AgentContainer {
    name: string;
    running: boolean;
    status: string;
}

export interface AgentService {
    name: string;
    running: boolean;
    systemd: string;
    http: string;
}

export function toAgentContainer(container: ContainerSummary): AgentContainer {
    const running = container.state === "running";
    const status = running
        ? `fonctionne normalement, démarré depuis : ${container.status.replace(/^Up /, "")}`
        : `arrêté ou en erreur (${container.status})`;
    return { name: container.name, running, status };
}

export function toAgentService(service: HomelabService): AgentService {
    const systemdOk = service.unit === null || service.state === "active";
    const httpOk = service.http?.reachable ?? true;
    return {
        name: service.name,
        running: systemdOk && httpOk,
        systemd: service.unit === null ? "non surveillé" : service.state,
        http: describeHttp(service.http),
    };
}

function describeHttp(http: HomelabService["http"]): string {
    if (http === null) return "pas de vérification HTTP pour ce service (normal)";
    return http.reachable ? `répond (HTTP ${http.status})` : "ne répond pas";
}
