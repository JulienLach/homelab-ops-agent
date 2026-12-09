import { describe, expect, it } from "vitest";
import { toAgentContainer, toAgentService } from "../services/agentFormat.js";

describe("toAgentContainer", () => {
    it("décrit explicitement un conteneur en marche", () => {
        expect(toAgentContainer({ name: "ollama", image: "ollama", state: "running", status: "Up About an hour" })).toEqual({
            name: "ollama",
            running: true,
            status: "fonctionne normalement, démarré depuis : About an hour",
        });
    });

    it("signale un conteneur arrêté avec son statut Docker", () => {
        const container = toAgentContainer({ name: "db", image: "pg", state: "exited", status: "Exited (137) 5 minutes ago" });

        expect(container.running).toBe(false);
        expect(container.status).toContain("Exited (137)");
    });
});

describe("toAgentService", () => {
    it("ne présente pas l'absence de sonde HTTP comme une panne", () => {
        const service = toAgentService({ name: "Hermes", unit: "hermes-gateway", state: "active", http: null });

        expect(service.running).toBe(true);
        expect(service.http).toContain("normal");
    });

    it("n'expose pas l'URL interne de la sonde", () => {
        const service = toAgentService({
            name: "Orca ADE server",
            unit: "orca-serve",
            state: "active",
            http: { url: "http://host.docker.internal:6768", reachable: true, status: 200, latencyMs: 4 },
        });

        expect(service).toEqual({ name: "Orca ADE server", running: true, systemd: "active", http: "répond (HTTP 200)" });
    });

    it("marque le service en panne si systemd est actif mais que HTTP ne répond pas", () => {
        const service = toAgentService({
            name: "Orca ADE server",
            unit: "orca-serve",
            state: "active",
            http: { url: "http://x", reachable: false, status: null, latencyMs: 3001 },
        });

        expect(service.running).toBe(false);
    });
});
