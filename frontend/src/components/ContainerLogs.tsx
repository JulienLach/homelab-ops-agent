import { useEffect, useState } from "react";
import { getContainerLogs } from "../services/api";

// Dernières lignes de logs d'un conteneur, chargées à l'ouverture
export function ContainerLogs({ name }: { name: string }) {
    const [logs, setLogs] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        getContainerLogs(name)
            .then((result) => setLogs(result.logs))
            .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
    }, [name]);

    if (error) return <p className="logs error">{error}</p>;
    if (logs === null) return <p className="logs muted">Chargement des logs…</p>;
    return <pre className="logs">{logs.trim() || "Aucun log"}</pre>;
}
