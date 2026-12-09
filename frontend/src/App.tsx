import "./App.css";
import { useHealth } from "./hooks/useHealth";

function StatusLine({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
    return (
        <li className="status-line">
            <span className={ok ? "dot dot-ok" : "dot dot-ko"} aria-hidden="true" />
            <strong>{label}</strong>
            <span className="detail">{detail}</span>
        </li>
    );
}

export default function App() {
    const { health, error } = useHealth();

    return (
        <main className="app">
            <h1>Homelab Ops Agent</h1>
            <p className="subtitle">Agent IA auto-hébergé qui surveille le homelab.</p>

            <section className="card">
                <h2>État de la stack</h2>
                {error && <p className="error">Backend injoignable : {error}</p>}
                {!health && !error && <p>Vérification…</p>}
                {health && (
                    <ul>
                        <StatusLine label="Backend" ok detail="en ligne" />
                        <StatusLine
                            label="Ollama"
                            ok={health.ollama.reachable}
                            detail={health.ollama.reachable ? "joignable" : "injoignable"}
                        />
                        <StatusLine
                            label="Modèle"
                            ok={health.ollama.modelReady}
                            detail={`${health.ollama.model} ${health.ollama.modelReady ? "prêt" : "non téléchargé"}`}
                        />
                    </ul>
                )}
            </section>

            <section className="card muted">
                <h2>Chat avec l'agent</h2>
                <p>À venir (étape 2 de la roadmap).</p>
            </section>
        </main>
    );
}
