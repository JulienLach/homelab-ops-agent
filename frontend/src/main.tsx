import * as Sentry from "@sentry/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// SDK Sentry, compatible GlitchTip (ADR 0006). DSN figé au build : vide = suivi d'erreurs désactivé
const glitchtipDsn = import.meta.env.VITE_GLITCHTIP_DSN;
if (glitchtipDsn) {
    Sentry.init({ dsn: glitchtipDsn, environment: import.meta.env.MODE });
}

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <App />
    </StrictMode>,
);
