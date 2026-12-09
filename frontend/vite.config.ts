import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// En dev, Vite relaie /api vers le backend local : même URL qu'en prod (où c'est nginx qui relaie)
export default defineConfig({
    plugins: [react()],
    server: {
        proxy: {
            "/api": "http://localhost:3000",
        },
    },
});
