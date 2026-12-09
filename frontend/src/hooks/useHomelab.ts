import { useEffect, useState } from "react";
import type { HomelabOverview, ResourceHistory } from "../interfaces/homelab";
import { getHomelab } from "../services/api";
import { cpuPercent } from "../utils/homelabHealth";

const REFRESH_INTERVAL_MS = 30_000; // même rythme que le timer systemd de l'hôte
const MAX_SAMPLES = 60; // 60 relevés toutes les 30 s = les 30 dernières minutes

function appendSample(history: ResourceHistory, overview: HomelabOverview): ResourceHistory {
    if (!overview.system) return history;
    return {
        cpu: [...history.cpu, cpuPercent(overview.system)].slice(-MAX_SAMPLES),
        memory: [...history.memory, overview.system.memory.usedPercent].slice(-MAX_SAMPLES),
    };
}

export function useHomelab() {
    const [overview, setOverview] = useState<HomelabOverview | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [history, setHistory] = useState<ResourceHistory>({ cpu: [], memory: [] });

    useEffect(() => {
        const load = () =>
            getHomelab()
                .then((data) => {
                    setOverview(data);
                    setHistory((previous) => appendSample(previous, data));
                    setError(null);
                })
                .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
        void load();
        const timer = setInterval(load, REFRESH_INTERVAL_MS);
        return () => clearInterval(timer);
    }, []);

    return { overview, error, history };
}
