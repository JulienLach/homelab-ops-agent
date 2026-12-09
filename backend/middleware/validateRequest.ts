import type { NextFunction, Request, Response } from "express";
import createError from "http-errors";
import type { ZodType } from "zod";

// Valide req.body avec un schéma Zod : 400 si invalide, sinon remplace le body par la version nettoyée
export function validateBody(schema: ZodType) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        const result = schema.safeParse(req.body);
        if (!result.success) {
            next(createError(400, "Invalid request body"));
            return;
        }
        req.body = result.data;
        next();
    };
}
