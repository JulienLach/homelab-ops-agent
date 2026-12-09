import { readFile, statfs } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { env } from "../config/env.js";

const BYTES_PER_MB = 1024 * 1024;
const BYTES_PER_GB = 1024 * BYTES_PER_MB;
const SECONDS_PER_HOUR = 3600;

export interface SystemResources {
    cpuCount: number;
    load1m: number; // charge moyenne sur 1 min (> cpuCount = machine saturée)
    memory: { totalMb: number; availableMb: number; usedPercent: number };
    disk: { totalGb: number; freeGb: number; usedPercent: number } | null;
    uptimeHours: number;
}

// Un conteneur partage le noyau de l'hôte : /proc/meminfo, loadavg et uptime sont ceux de l'hôte
export async function getSystemResources(): Promise<SystemResources> {
    return {
        cpuCount: os.cpus().length,
        load1m: round(os.loadavg()[0] ?? 0),
        memory: await getMemory(),
        disk: await getDisk(),
        uptimeHours: round(os.uptime() / SECONDS_PER_HOUR),
    };
}

// MemAvailable est plus juste que os.freemem() (qui ignore le cache libérable)
export function parseMemAvailableKb(meminfo: string): number | null {
    const match = /^MemAvailable:\s+(\d+) kB$/m.exec(meminfo);
    return match ? Number(match[1]) : null;
}

async function getMemory(): Promise<SystemResources["memory"]> {
    const total = os.totalmem();
    const availableKb = parseMemAvailableKb(await readFile("/proc/meminfo", "utf8").catch(() => ""));
    const available = availableKb === null ? os.freemem() : availableKb * 1024;
    return {
        totalMb: Math.round(total / BYTES_PER_MB),
        availableMb: Math.round(available / BYTES_PER_MB),
        usedPercent: percent(total - available, total),
    };
}

// Le dossier host-status est monté depuis l'hôte : statfs dessus donne le disque de l'hôte
async function getDisk(): Promise<SystemResources["disk"]> {
    try {
        const stats = await statfs(path.dirname(env.HOST_STATUS_FILE));
        const total = stats.blocks * stats.bsize;
        const free = stats.bavail * stats.bsize;
        return { totalGb: round(total / BYTES_PER_GB), freeGb: round(free / BYTES_PER_GB), usedPercent: percent(total - free, total) };
    } catch {
        return null;
    }
}

function percent(part: number, total: number): number {
    return total === 0 ? 0 : Math.round((part / total) * 100);
}

function round(value: number): number {
    return Math.round(value * 10) / 10;
}
