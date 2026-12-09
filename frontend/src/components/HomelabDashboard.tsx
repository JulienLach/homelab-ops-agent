import type { ContainerSummary, HomelabService, SystemResources } from "../interfaces/homelab";
import { useHomelab } from "../hooks/useHomelab";

function Resources({ system }: { system: SystemResources | null }) {
    if (!system) return <p className="error">Ressources indisponibles</p>;
    return (
        <ul className="stats">
            <li><strong>{system.load1m}</strong> charge ({system.cpuCount} CPU)</li>
            <li><strong>{system.memory.usedPercent} %</strong> RAM ({system.memory.availableMb} Mo libres)</li>
            {system.disk && <li><strong>{system.disk.usedPercent} %</strong> disque ({system.disk.freeGb} Go libres)</li>}
            <li><strong>{system.uptimeHours} h</strong> uptime</li>
        </ul>
    );
}

function serviceDetail(service: HomelabService): string {
    const parts = [];
    if (service.unit) parts.push(`systemd : ${service.state}`);
    if (service.http) parts.push(service.http.reachable ? `HTTP ${service.http.status} en ${service.http.latencyMs} ms` : "HTTP injoignable");
    return parts.join(" · ");
}

function isServiceUp(service: HomelabService): boolean {
    const systemdOk = !service.unit || service.state === "active";
    return systemdOk && (service.http?.reachable ?? true);
}

function Services({ services }: { services: HomelabService[] }) {
    if (services.length === 0) return <p className="detail">Aucun service : le timer de l'hôte est-il installé ? (voir runbook)</p>;
    return (
        <ul>
            {services.map((service) => (
                <li key={service.name} className="status-line">
                    <span className={isServiceUp(service) ? "dot dot-ok" : "dot dot-ko"} aria-hidden="true" />
                    <strong>{service.name}</strong>
                    <span className="detail">{serviceDetail(service)}</span>
                </li>
            ))}
        </ul>
    );
}

function Containers({ containers }: { containers: ContainerSummary[] | null }) {
    if (!containers) return <p className="error">Proxy Docker injoignable</p>;
    return (
        <ul>
            {containers.map((container) => (
                <li key={container.name} className="status-line">
                    <span className={container.state === "running" ? "dot dot-ok" : "dot dot-ko"} aria-hidden="true" />
                    <strong>{container.name}</strong>
                    <span className="detail">{container.status}</span>
                </li>
            ))}
        </ul>
    );
}

export function HomelabDashboard() {
    const { overview, error } = useHomelab();

    return (
        <section className="card">
            <h2>Mon homelab</h2>
            {error && <p className="error">{error}</p>}
            {!overview && !error && <p>Chargement…</p>}
            {overview && (
                <>
                    <h3>Ressources</h3>
                    <Resources system={overview.system} />
                    <h3>Services</h3>
                    <Services services={overview.services} />
                    <h3>Conteneurs</h3>
                    <Containers containers={overview.containers} />
                </>
            )}
        </section>
    );
}
