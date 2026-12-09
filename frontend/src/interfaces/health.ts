export interface OllamaStatus {
    reachable: boolean;
    model: string;
    modelReady: boolean;
}

export interface HealthStatus {
    status: "ok";
    ollama: OllamaStatus;
    hermes: { enabled: boolean };
}
