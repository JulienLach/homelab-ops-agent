import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        include: ["test/**/*.test.ts"],
        // Port 9 ("discard") : connexion refusée immédiatement, pour tester le cas "Ollama injoignable" sans mock
        env: { NODE_ENV: "test", OLLAMA_URL: "http://127.0.0.1:9" },
    },
});
