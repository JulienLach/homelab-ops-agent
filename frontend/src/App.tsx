import "./App.css";
import { Chat } from "./components/Chat";
import { HomelabDashboard } from "./components/HomelabDashboard";
import { useHealth } from "./hooks/useHealth";
import { useHomelab } from "./hooks/useHomelab";
import type { HealthStatus } from "./interfaces/health";
import type { HomelabOverview } from "./interfaces/homelab";
import { countAlerts } from "./utils/homelabHealth";

// Adresse de GlitchTip figée au build (GLITCHTIP_DOMAIN du .env) : vide = pas de lien
const GLITCHTIP_URL = import.meta.env.VITE_GLITCHTIP_URL;

function StatusPill({ label, ok, title }: { label: string; ok: boolean; title: string }) {
    return (
        <li className={ok ? "pill pill-ok" : "pill pill-ko"} title={title}>
            <span className="dot" aria-hidden="true" />
            {label}
        </li>
    );
}

// Modèle de l'agent : vert seulement si Ollama répond et que le modèle est téléchargé
function ModelStatus({ health, error }: { health: HealthStatus | null; error: string | null }) {
    if (error) return <StatusPill label="Backend injoignable" ok={false} title={error} />;
    if (!health) return <li className="pill">Vérification…</li>;

    const { reachable, modelReady, model } = health.ollama;
    const title = !reachable ? "Ollama injoignable" : modelReady ? "modèle prêt" : "modèle non téléchargé";
    return <StatusPill label={model} ok={reachable && modelReady} title={title} />;
}

// Résumé global : ce qui mérite l'attention, sans lire tout le tableau de bord
function AlertsSummary({ overview }: { overview: HomelabOverview | null }) {
    if (!overview) return null;
    const alerts = countAlerts(overview);
    const label = alerts === 0 ? "Tout est opérationnel" : `${alerts} point${alerts > 1 ? "s" : ""} à surveiller`;
    return <StatusPill label={label} ok={alerts === 0} title="Services, conteneurs et ressources critiques (≥ 90 %)" />;
}


// Triangle d'alerte : signale le lien vers la supervision des erreurs
function AlertIcon() {
    return (
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3 2 21h20L12 3z" />
            <path d="M12 10v5M12 18h.01" />
        </svg>
    );
}

export default function App() {
    const { overview, error, history } = useHomelab();
    const { health, error: healthError } = useHealth();

    return (
        <div className="app">
            <header className="header">
                <div className="brand">
                    <img className="logo" src="/favicon.svg" alt="" />
                    <div>
                        <h1>Homelab Ops Agent</h1>
                        <p className="muted">Supervision du serveur et agent IA local</p>
                    </div>
                </div>
                <div className="header-actions">
                    <ul className="pills" aria-label="État du serveur et de l'agent">
                        <AlertsSummary overview={overview} />
                        <ModelStatus health={health} error={healthError} />
                    </ul>
                    {GLITCHTIP_URL && (
                        <a
                            className="button"
                            href={GLITCHTIP_URL}
                            target="_blank"
                            rel="noreferrer"
                            title="Ouvrir GlitchTip : erreurs remontées par le backend et l'interface"
                        >
                            <AlertIcon />
                            Suivi des erreurs
                            <span className="button-hint">GlitchTip ↗</span>
                        </a>
                    )}
                </div>
            </header>

            <main className="layout">
                <HomelabDashboard overview={overview} error={error} history={history} />
                <Chat hermesEnabled={health?.hermes.enabled ?? false} />
            </main>
        </div>
    );
}
