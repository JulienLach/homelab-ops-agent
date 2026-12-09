import type { NextFunction, Request, Response } from "express";
import createError, { isHttpError } from "http-errors";
import { logger } from "../utils/logger.js";

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
    next(createError(404, "Route not found"));
}

// Seul middleware d'erreur, monté en dernier. Les erreurs 5xx sont aussi envoyées à GlitchTip
// par l'intégration Express du SDK (automatique dès que Sentry.init a tourné dans instrument.ts)
export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction): void {
    if (isHttpError(error) && error.expose) {
        res.status(error.status).json({ error: error.message });
        return;
    }
    logger.error("Unhandled error", {
        path: req.path,
        stack: error instanceof Error ? error.stack : String(error),
    });
    res.status(500).json({ error: "Internal server error" });
}
