import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./utils/logger.js";

const server = createApp().listen(env.PORT, () => {
    logger.info(`Backend listening on port ${env.PORT}`);
});

// `docker compose stop` envoie SIGTERM : on termine les requêtes en cours avant de quitter
process.on("SIGTERM", () => {
    logger.info("SIGTERM received, shutting down");
    server.close(() => process.exit(0));
});
