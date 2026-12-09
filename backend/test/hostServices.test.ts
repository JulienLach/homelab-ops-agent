import { describe, expect, it } from "vitest";
import { parseHostStatus } from "../services/hostServices.service.js";
import { parseMemAvailableKb } from "../services/system.service.js";

const status = (updatedAt: string) =>
    JSON.stringify({ updatedAt, services: [{ name: "Hermes", unit: "hermes-gateway", state: "active" }] });

describe("parseHostStatus", () => {
    it("garde l'état systemd quand le fichier est récent", () => {
        const now = new Date("2026-12-09T10:00:30Z");

        expect(parseHostStatus(status("2026-12-09T10:00:00Z"), now)).toEqual([
            { name: "Hermes", unit: "hermes-gateway", state: "active" },
        ]);
    });

    it("passe en 'unknown' quand le timer n'a pas écrit depuis plus de 2 min", () => {
        const now = new Date("2026-12-09T10:05:00Z");

        expect(parseHostStatus(status("2026-12-09T10:00:00Z"), now)[0]?.state).toBe("unknown");
    });

    it("rejette un fichier mal formé", () => {
        expect(() => parseHostStatus('{"services": "oops"}', new Date())).toThrow();
    });
});

describe("parseMemAvailableKb", () => {
    it("lit MemAvailable dans /proc/meminfo", () => {
        expect(parseMemAvailableKb("MemTotal:  16000000 kB\nMemAvailable:   8000000 kB\n")).toBe(8000000);
    });

    it("renvoie null si la ligne est absente", () => {
        expect(parseMemAvailableKb("MemTotal: 1 kB\n")).toBeNull();
    });
});
