// Chargé avant tout le reste via `node --import` : le SDK doit s'initialiser avant qu'Express soit importé.
// GlitchTip est compatible avec le protocole Sentry : on utilise donc le SDK officiel de Sentry (ADR 0006).
import * as Sentry from "@sentry/node";
import { env } from "./config/env.js";

const TRACES_SAMPLE_RATE = 1.0; // 100 % des requêtes tracées : trafic minime sur un homelab

if (env.GLITCHTIP_DSN) {
    Sentry.init({
        dsn: env.GLITCHTIP_DSN,
        environment: env.NODE_ENV,
        tracesSampleRate: TRACES_SAMPLE_RATE,
    });
}
