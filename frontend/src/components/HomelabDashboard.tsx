import { useState } from "react";
import type { ContainerSummary, HomelabOverview, HomelabService, ResourceHistory, SystemResources } from "../interfaces/homelab";
import { ContainerLogs } from "./ContainerLogs";
import { Sparkline } from "./Sparkline";
import { CRITICAL_PERCENT, WARN_PERCENT, cpuPercent, isServiceUp } from "../utils/homelabHealth";

const COMPOSE_PREFIX = /^homelab-ops-agent-/;
const REPLICA_SUFFIX = /-\d+$/;

function Gauge({ label, percent, detail, history }: { label: string; percent: number; detail: string; history?: number[] }) {
    return (
        <li className="tile">
            <span className="tile-label">{label}</span>
            {/* Valeur et mini-courbe sur la même ligne : toutes les tuiles gardent la même hauteur */}
            <span className="tile-value-row">
                <span className="tile-value">{percent} %</span>
                {history && <Sparkline values={history} label={`${label} sur les 30 dernières minutes`} />}
            </span>
            <meter min={0} max={100} low={WARN_PERCENT} high={CRITICAL_PERCENT} optimum={0} value={percent} />
            <span className="muted small">{detail}</span>
        </li>
    );
}

function Resources({ system, history }: { system: SystemResources | null; history: ResourceHistory }) {
    if (!system) return <p className="error">Ressources indisponibles</p>;
    return (
        <ul className="tiles">
            <Gauge
                label="CPU"
                percent={cpuPercent(system)}
                detail={`charge ${system.load1m} · ${system.cpuCount} cœurs`}
                history={history.cpu}
            />
            <Gauge
                label="Mémoire"
                percent={system.memory.usedPercent}
                detail={`${system.memory.availableMb} Mo libres`}
                history={history.memory}
            />
            {system.disk && <Gauge label="Disque" percent={system.disk.usedPercent} detail={`${system.disk.freeGb} Go libres`} />}
            <li className="tile">
                <span className="tile-label">Uptime</span>
                <span className="tile-value">{system.uptimeHours} h</span>
            </li>
        </ul>
    );
}

function serviceDetail(service: HomelabService): string {
    const parts = [];
    if (service.unit) parts.push(`systemd ${service.state}`);
    if (service.http) parts.push(service.http.reachable ? `HTTP ${service.http.status} · ${service.http.latencyMs} ms` : "HTTP injoignable");
    return parts.join(" · ");
}

function Row({ ok, name, detail }: { ok: boolean; name: string; detail: string }) {
    return (
        <li className="row">
            <span className={ok ? "dot dot-ok" : "dot dot-ko"} aria-hidden="true" />
            <span className="row-name">{name}</span>
            <span className="row-detail">{detail}</span>
        </li>
    );
}

function Services({ services }: { services: HomelabService[] }) {
    if (services.length === 0) return <p className="muted">Aucun service : le timer de l'hôte est-il installé ? (voir runbook)</p>;
    return (
        <ul className="rows">
            {services.map((service) => (
                <Row key={service.name} ok={isServiceUp(service)} name={service.name} detail={serviceDetail(service)} />
            ))}
        </ul>
    );
}

// Nom court pour l'affichage : "homelab-ops-agent-backend-1" devient "backend"
function shortName(name: string): string {
    return name.replace(COMPOSE_PREFIX, "").replace(REPLICA_SUFFIX, "");
}

// Un clic sur un conteneur affiche ses derniers logs, un second les masque
function ContainerRow({ container }: { container: ContainerSummary }) {
    const [open, setOpen] = useState(false);
    return (
        <li>
            <button
                type="button"
                className="row row-button"
                aria-expanded={open}
                title={`${container.name} · ${container.image} · cliquer pour voir les logs`}
                onClick={() => setOpen(!open)}
            >
                <span className={container.state === "running" ? "dot dot-ok" : "dot dot-ko"} aria-hidden="true" />
                <span className="row-name">{shortName(container.name)}</span>
                <span className="row-detail">{container.status}</span>
                <span className="chevron" aria-hidden="true">›</span>
            </button>
            {open && <ContainerLogs name={container.name} />}
        </li>
    );
}

function Containers({ containers }: { containers: ContainerSummary[] | null }) {
    if (!containers) return <p className="error">Proxy Docker injoignable</p>;
    return (
        <ul className="rows">
            {containers.map((container) => (
                <ContainerRow key={container.name} container={container} />
            ))}
        </ul>
    );
}

// Données chargées par App (useHomelab) : l'en-tête en a aussi besoin pour le résumé d'alertes
export function HomelabDashboard({ overview, error, history }: { overview: HomelabOverview | null; error: string | null; history: ResourceHistory }) {
    return (
        <section className="stack" aria-label="Serveur">
            {error && <p className="error panel">{error}</p>}
            {!overview && !error && <p className="muted panel">Chargement…</p>}
            {overview && (
                <>
                    <Resources system={overview.system} history={history} />
                    <div className="panel">
                        <h2>Services de l'hôte</h2>
                        <Services services={overview.services} />
                    </div>
                    <div className="panel">
                        <h2>
                            Conteneurs
                            {overview.containers && <span className="count">{overview.containers.length}</span>}
                        </h2>
                        <Containers containers={overview.containers} />
                    </div>
                </>
            )}
        </section>
    );
}
