import express from "express";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";
import { apiRateLimit } from "./middleware/rateLimit.js";
import { securityHeaders } from "./middleware/securityHeaders.js";
import { chatRouter } from "./routes/chat.routes.js";
import { healthRouter } from "./routes/health.routes.js";
import { hermesRouter } from "./routes/hermes.routes.js";
import { homelabRouter } from "./routes/homelab.routes.js";
import { mcpRouter } from "./routes/mcp.routes.js";

const JSON_BODY_LIMIT = "100kb";

// App séparée de server.ts : les tests l'importent sans ouvrir de port
export function createApp(): express.Express {
    const app = express();
    app.disable("x-powered-by");
    app.set("trust proxy", 1); // derrière nginx : la vraie IP client vient de X-Forwarded-For

    app.use(securityHeaders);
    app.use(express.json({ limit: JSON_BODY_LIMIT }));
    app.use("/api", apiRateLimit);

    app.use("/api/health", healthRouter);
    app.use("/api/chat", chatRouter);
    app.use("/api/homelab", homelabRouter);
    app.use("/api/hermes", hermesRouter);
    app.use("/api/mcp", mcpRouter);

    app.use(notFoundHandler);
    app.use(errorHandler);
    return app;
}
