import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        include: ["test/**/*.test.ts"],
        // Port 9 ("discard") : connexion refusée immédiatement, pour tester les pannes (Ollama, Docker) sans mock
        env: {
            NODE_ENV: "test",
            OLLAMA_URL: "http://127.0.0.1:9",
            DOCKER_PROXY_URL: "http://127.0.0.1:9",
            HOST_STATUS_FILE: "/nonexistent/services.json",
        },
    },
});
