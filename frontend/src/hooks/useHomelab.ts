import { useEffect, useState } from "react";
import type { HomelabOverview } from "../interfaces/homelab";
import { getHomelab } from "../services/api";

const REFRESH_INTERVAL_MS = 30_000; // même rythme que le timer systemd de l'hôte

export function useHomelab() {
    const [overview, setOverview] = useState<HomelabOverview | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const load = () =>
            getHomelab()
                .then((data) => {
                    setOverview(data);
                    setError(null);
                })
                .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
        void load();
        const timer = setInterval(load, REFRESH_INTERVAL_MS);
        return () => clearInterval(timer);
    }, []);

    return { overview, error };
}
