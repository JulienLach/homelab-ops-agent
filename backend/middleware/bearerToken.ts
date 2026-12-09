import { createHash, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import createError from "http-errors";

const BEARER_PREFIX = "Bearer ";

// Comparaison à temps constant (sur des empreintes de même longueur) : la durée
// de la vérification ne révèle rien du jeton attendu
function sameSecret(received: string, expected: string): boolean {
    const digest = (value: string) => createHash("sha256").update(value).digest();
    return timingSafeEqual(digest(received), digest(expected));
}

// Sans jeton configuré, la route n'existe pas (404) : la fonctionnalité est désactivée
export function requireBearerToken(expected: string | undefined): RequestHandler {
    return (req, _res, next) => {
        if (!expected) return next(createError(404, "Route not found"));
        const header = req.get("authorization") ?? "";
        const received = header.startsWith(BEARER_PREFIX) ? header.slice(BEARER_PREFIX.length) : "";
        if (!sameSecret(received, expected)) return next(createError(401, "Jeton invalide"));
        next();
    };
}
