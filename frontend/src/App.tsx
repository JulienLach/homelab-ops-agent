import "./App.css";
import { Chat } from "./components/Chat";
import { HomelabDashboard } from "./components/HomelabDashboard";
import { useHealth } from "./hooks/useHealth";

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

function AgentStatus() {
    const { health, error } = useHealth();
    if (error) return <p className="pill pill-ko">Backend injoignable</p>;
    if (!health) return <p className="pill">Vérification…</p>;

    const { reachable, modelReady, model } = health.ollama;
    return (
        <ul className="pills" aria-label="État de l'agent">
            <StatusPill label="Backend" ok title="en ligne" />
            <StatusPill label="Ollama" ok={reachable} title={reachable ? "joignable" : "injoignable"} />
            <StatusPill label={model} ok={modelReady} title={modelReady ? "modèle prêt" : "modèle non téléchargé"} />
        </ul>
    );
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
                    <AgentStatus />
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
                <HomelabDashboard />
                <Chat />
            </main>
        </div>
    );
}
