import env from "./config/env.js";
import logger from "./utils/logger.js";
import { connectDB, closeDB } from "./config/db.js";
import app from "./app.js";
import { connectRedis, closeRedis } from "./config/redis.js";
import { registerTaskListeners } from "./events/task.listeners.js";

const startServer = async () => {
  try {
    await Promise.all([connectDB(), connectRedis()]);

    // Register application event listeners
    registerTaskListeners();

    const PORT = env.PORT;

    const server = app.listen(PORT, () => {
      logger.info(`Server running on port ${PORT}`);
    });

    const gracefulShutdown = async () => {
      const shutdownTimeout = setTimeout(() => {
        logger.error("Shutdown timeout exceeded");
        process.exit(1);
      }, 10000);

      logger.info("SHUTDOWN STARTED!");

      server.close(async () => {
        await Promise.all([closeDB(), closeRedis()]);

        clearTimeout(shutdownTimeout);
        logger.info("Server shut down successfully");

        process.exit(0);
      });
    };

    process.once("SIGINT", gracefulShutdown);
    process.once("SIGTERM", gracefulShutdown);
  } catch (error) {
    logger.error(error, "Server startup failed");
    process.exit(1);
  }
};

startServer();
