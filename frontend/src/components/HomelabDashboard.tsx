import type { ContainerSummary, HomelabService, SystemResources } from "../interfaces/homelab";
import { useHomelab } from "../hooks/useHomelab";

// Seuils des jauges (en %) : vert en dessous de WARN, orange jusqu'à CRITICAL, rouge au-delà
const WARN_PERCENT = 70;
const CRITICAL_PERCENT = 90;
const COMPOSE_PREFIX = /^homelab-ops-agent-/;
const REPLICA_SUFFIX = /-\d+$/;

function Gauge({ label, percent, detail }: { label: string; percent: number; detail: string }) {
    return (
        <li className="tile">
            <span className="tile-label">{label}</span>
            <span className="tile-value">{percent} %</span>
            <meter min={0} max={100} low={WARN_PERCENT} high={CRITICAL_PERCENT} optimum={0} value={percent} />
            <span className="muted small">{detail}</span>
        </li>
    );
}

function Resources({ system }: { system: SystemResources | null }) {
    if (!system) return <p className="error">Ressources indisponibles</p>;
    const cpuPercent = Math.min(100, Math.round((system.load1m / system.cpuCount) * 100));
    return (
        <ul className="tiles">
            <Gauge label="CPU" percent={cpuPercent} detail={`charge ${system.load1m} · ${system.cpuCount} cœurs`} />
            <Gauge label="Mémoire" percent={system.memory.usedPercent} detail={`${system.memory.availableMb} Mo libres`} />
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

function isServiceUp(service: HomelabService): boolean {
    const systemdOk = !service.unit || service.state === "active";
    return systemdOk && (service.http?.reachable ?? true);
}

function Row({ ok, name, title, detail }: { ok: boolean; name: string; title?: string; detail: string }) {
    return (
        <li className="row">
            <span className={ok ? "dot dot-ok" : "dot dot-ko"} aria-hidden="true" />
            <span className="row-name" title={title}>{name}</span>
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

function Containers({ containers }: { containers: ContainerSummary[] | null }) {
    if (!containers) return <p className="error">Proxy Docker injoignable</p>;
    return (
        <ul className="rows">
            {containers.map((container) => (
                <Row
                    key={container.name}
                    ok={container.state === "running"}
                    name={shortName(container.name)}
                    title={`${container.name} · ${container.image}`}
                    detail={container.status}
                />
            ))}
        </ul>
    );
}

export function HomelabDashboard() {
    const { overview, error } = useHomelab();

    return (
        <section className="stack" aria-label="Serveur">
            {error && <p className="error panel">{error}</p>}
            {!overview && !error && <p className="muted panel">Chargement…</p>}
            {overview && (
                <>
                    <Resources system={overview.system} />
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
