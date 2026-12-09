import { readFile } from "node:fs/promises";
import { z } from "zod";
import { env } from "../config/env.js";

const HTTP_CHECK_TIMEOUT_MS = 3000;
const SERVER_ERROR_STATUS = 500;
// Le timer écrit toutes les 30 s : au-delà de 2 min, l'info n'est plus fiable
const STALE_AFTER_MS = 2 * 60 * 1000;

const hostStatusSchema = z.object({
    updatedAt: z.iso.datetime(),
    services: z.array(z.object({ name: z.string(), unit: z.string(), state: z.string() })),
});

export interface HttpCheck {
    url: string;
    reachable: boolean;
    status: number | null;
    latencyMs: number;
}

export interface HomelabService {
    name: string;
    unit: string | null;
    state: string; // état systemd (active, inactive, failed...) ou "unknown"
    http: HttpCheck | null;
}

// Fusionne l'état systemd (fichier de l'hôte) et les sondes HTTP, par nom de service
export async function getHomelabServices(): Promise<HomelabService[]> {
    const [systemdServices, httpChecks] = await Promise.all([readHostServices(), runHttpChecks()]);
    const services: HomelabService[] = systemdServices.map((service) => ({ ...service, http: null }));
    for (const check of httpChecks) {
        const existing = services.find((service) => service.name === check.name);
        if (existing) existing.http = check.result;
        else services.push({ name: check.name, unit: null, state: "unknown", http: check.result });
    }
    return services;
}

export function parseHostStatus(raw: string, now: Date): Omit<HomelabService, "http">[] {
    const status = hostStatusSchema.parse(JSON.parse(raw));
    const isStale = now.getTime() - new Date(status.updatedAt).getTime() > STALE_AFTER_MS;
    return status.services.map(({ name, unit, state }) => ({ name, unit, state: isStale ? "unknown" : state }));
}

async function readHostServices(): Promise<Omit<HomelabService, "http">[]> {
    try {
        return parseHostStatus(await readFile(env.HOST_STATUS_FILE, "utf8"), new Date());
    } catch {
        return []; // fichier absent (timer pas installé) ou invalide
    }
}

async function runHttpChecks(): Promise<{ name: string; result: HttpCheck }[]> {
    return Promise.all(env.HTTP_CHECKS.map(async ({ name, url }) => ({ name, result: await checkHttp(url) })));
}

// N'importe quelle réponse HTTP < 500 (même 401 ou 404) prouve que le service est vivant
export async function checkHttp(url: string): Promise<HttpCheck> {
    const start = Date.now();
    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(HTTP_CHECK_TIMEOUT_MS) });
        const reachable = response.status < SERVER_ERROR_STATUS;
        return { url, reachable, status: response.status, latencyMs: Date.now() - start };
    } catch {
        return { url, reachable: false, status: null, latencyMs: Date.now() - start };
    }
}
