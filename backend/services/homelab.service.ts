import { listContainers, type ContainerSummary } from "./docker.service.js";
import { getHomelabServices, type HomelabService } from "./hostServices.service.js";
import { getSystemResources, type SystemResources } from "./system.service.js";

export interface HomelabOverview {
    system: SystemResources | null;
    services: HomelabService[];
    containers: ContainerSummary[] | null; // null = proxy Docker injoignable
}

// Vue d'ensemble pour le tableau de bord : une source en panne ne bloque pas les autres
export async function getHomelabOverview(): Promise<HomelabOverview> {
    const [system, services, containers] = await Promise.all([
        getSystemResources().catch(() => null),
        getHomelabServices(),
        listContainers().catch(() => null),
    ]);
    return { system, services, containers };
}
