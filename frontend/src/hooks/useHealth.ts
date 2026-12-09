import { useEffect, useState } from "react";
import type { HealthStatus } from "../interfaces/health";
import { getHealth } from "../services/api";

export function useHealth() {
    const [health, setHealth] = useState<HealthStatus | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        getHealth()
            .then(setHealth)
            .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
    }, []);

    return { health, error };
}
