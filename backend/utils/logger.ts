import winston from "winston";
import { env } from "../config/env.js";

// JSON en prod (lisible par `docker compose logs` + outils), texte coloré en dev
const format =
    env.NODE_ENV === "production"
        ? winston.format.combine(winston.format.timestamp(), winston.format.json())
        : winston.format.combine(winston.format.colorize(), winston.format.simple());

export const logger = winston.createLogger({
    level: env.LOG_LEVEL,
    format,
    transports: [new winston.transports.Console({ silent: env.NODE_ENV === "test" })],
});
