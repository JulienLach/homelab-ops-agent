import createError, { isHttpError } from "http-errors";
import { z } from "zod";
import { env } from "../config/env.js";

const DOCKER_TIMEOUT_MS = 3000;
const LOG_TAIL_LINES = 40;
const MAX_LOG_CHARS = 3000; // le prompt d'un petit modèle sur CPU doit rester court
const FRAME_HEADER_SIZE = 8;

const containerListSchema = z.array(
    z.object({
        Id: z.string(),
        Names: z.array(z.string()),
        Image: z.string(),
        State: z.string(),
        Status: z.string(),
    }),
);

export interface ContainerSummary {
    name: string;
    image: string;
    state: string; // running, exited, restarting...
    status: string; // ex : "Up 2 hours (healthy)", "Exited (137) 5 minutes ago"
}

export async function listContainers(): Promise<ContainerSummary[]> {
    const response = await dockerGet("/containers/json?all=true");
    const containers = containerListSchema.parse(await response.json());
    return containers.map((container) => ({
        name: container.Names[0]?.replace(/^\//, "") ?? container.Id.slice(0, 12),
        image: container.Image,
        state: container.State,
        status: container.Status,
    }));
}

// Le nom doit exister dans la liste : on ne construit jamais d'URL avec une valeur arbitraire du LLM
// Nom exact, ou nom court s'il ne correspond qu'à un conteneur ("backend" pour
// "homelab-ops-agent-backend-1") : un petit modèle ne recopie pas toujours le nom complet.
// L'URL est construite avec le nom trouvé dans la liste, jamais avec la saisie du modèle
function resolveContainerName(name: string, containers: ContainerSummary[]): string {
    const names = containers.map((container) => container.name);
    if (names.includes(name)) return name;
    const matches = names.filter((candidate) => candidate.toLowerCase().includes(name.toLowerCase()));
    if (matches.length === 1 && matches[0]) return matches[0];
    if (matches.length > 1) throw createError(400, `Nom ambigu : ${name} (${matches.join(", ")})`);
    throw createError(404, `Conteneur inconnu : ${name}`);
}

export async function getContainerLogs(requested: string): Promise<{ container: string; logs: string }> {
    const name = resolveContainerName(requested, await listContainers().catch(dockerUnavailable));
    const response = await dockerGet(
        `/containers/${encodeURIComponent(name)}/logs?stdout=1&stderr=1&tail=${LOG_TAIL_LINES}`,
    );
    const logs = demuxDockerLogs(Buffer.from(await response.arrayBuffer()));
    return { container: name, logs: logs.slice(-MAX_LOG_CHARS) };
}

// Sans TTY, Docker préfixe chaque bloc de logs d'un en-tête de 8 octets :
// [type de flux, 0, 0, 0, taille sur 4 octets big-endian]
export function demuxDockerLogs(buffer: Buffer): string {
    if (!isMultiplexed(buffer)) return buffer.toString("utf8");
    const chunks: Buffer[] = [];
    let offset = 0;
    while (offset + FRAME_HEADER_SIZE <= buffer.length) {
        const size = buffer.readUInt32BE(offset + 4);
        chunks.push(buffer.subarray(offset + FRAME_HEADER_SIZE, offset + FRAME_HEADER_SIZE + size));
        offset += FRAME_HEADER_SIZE + size;
    }
    return Buffer.concat(chunks).toString("utf8");
}

function isMultiplexed(buffer: Buffer): boolean {
    return buffer.length >= FRAME_HEADER_SIZE && buffer[0]! <= 2 && buffer[1] === 0 && buffer[2] === 0 && buffer[3] === 0;
}

// Proxy Docker arrêté ou en erreur : 503 lisible plutôt qu'une 500 générique
// (expose: true, car http-errors masque par défaut le message des erreurs 5xx)
function dockerUnavailable(error: unknown): never {
    if (isHttpError(error)) throw error;
    throw createError(503, "Proxy Docker injoignable", { expose: true });
}

async function dockerGet(apiPath: string): Promise<Response> {
    const response = await fetch(`${env.DOCKER_PROXY_URL}${apiPath}`, {
        signal: AbortSignal.timeout(DOCKER_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`API Docker : HTTP ${response.status}`);
    return response;
}
