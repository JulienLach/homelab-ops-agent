import type { NextFunction, Request, Response } from "express";

// L'API ne renvoie que du JSON : on interdit tout le reste (scripts, iframes, sniffing de type)
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
}
