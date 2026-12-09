export interface SystemResources {
    cpuCount: number;
    load1m: number;
    memory: { totalMb: number; availableMb: number; usedPercent: number };
    disk: { totalGb: number; freeGb: number; usedPercent: number } | null;
    uptimeHours: number;
}

export interface HomelabService {
    name: string;
    unit: string | null;
    state: string;
    http: { url: string; reachable: boolean; status: number | null; latencyMs: number } | null;
}

export interface ContainerSummary {
    name: string;
    image: string;
    state: string;
    status: string;
}

export interface HomelabOverview {
    system: SystemResources | null;
    services: HomelabService[];
    containers: ContainerSummary[] | null;
}

// Historique des jauges (en %), constitué côté navigateur tant que la page est ouverte
export interface ResourceHistory {
    cpu: number[];
    memory: number[];
}
