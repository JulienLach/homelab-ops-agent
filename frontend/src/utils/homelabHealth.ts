import type { HomelabOverview, HomelabService, SystemResources } from "../interfaces/homelab";

// Seuils des jauges (en %) : vert en dessous de WARN, orange jusqu'à CRITICAL, rouge au-delà
export const WARN_PERCENT = 70;
export const CRITICAL_PERCENT = 90;

export function cpuPercent(system: SystemResources): number {
    return Math.min(100, Math.round((system.load1m / system.cpuCount) * 100));
}

export function isServiceUp(service: HomelabService): boolean {
    const systemdOk = !service.unit || service.state === "active";
    return systemdOk && (service.http?.reachable ?? true);
}

// Nombre de points à surveiller : service ou conteneur arrêté, ressource au-delà du seuil critique
export function countAlerts(overview: HomelabOverview): number {
    const servicesDown = overview.services.filter((service) => !isServiceUp(service)).length;
    const containersDown = overview.containers?.filter((container) => container.state !== "running").length ?? 0;
    const { system } = overview;
    const saturated = system
        ? [cpuPercent(system), system.memory.usedPercent, system.disk?.usedPercent ?? 0].filter((p) => p >= CRITICAL_PERCENT).length
        : 0;
    return servicesDown + containersDown + saturated;
}
