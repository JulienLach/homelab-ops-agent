// Chargé avant tout le reste via `node --import` : Sentry doit s'initialiser avant qu'Express soit importé
import * as Sentry from "@sentry/node";
import { env } from "./config/env.js";

const TRACES_SAMPLE_RATE = 1.0; // 100 % des requêtes tracées : trafic minime sur un homelab

if (env.SENTRY_DSN) {
    Sentry.init({
        dsn: env.SENTRY_DSN,
        environment: env.NODE_ENV,
        tracesSampleRate: TRACES_SAMPLE_RATE,
    });
}
