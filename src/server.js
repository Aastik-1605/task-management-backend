import env from "./config/env.js";
import logger from "./utils/logger.js";

import { connectDB, closeDB } from "./config/db.js";
import { connectRedis, closeRedis } from "./config/redis.js";

import { taskQueue, closeTaskQueue } from "./queues/task.queue.js";

import {
  connectQueueRedis,
  closeQueueRedisConnection,
} from "./config/queueRedis.js";

import app from "./app.js";
import { registerTaskListeners } from "./events/task.listeners.js";

const closeResources = async () => {
  let cleanupFailed = false;

  // Close BullMQ Queue before its Redis connection
  try {
    await closeTaskQueue();
    logger.info("BullMQ Queue closed successfully");
  } catch (error) {
    cleanupFailed = true;
    logger.error({ err: error }, "Failed to close BullMQ Queue");
  }

  // Close BullMQ Redis after the Queue
  try {
    await closeQueueRedisConnection();
    logger.info("BullMQ Redis closed successfully");
  } catch (error) {
    cleanupFailed = true;
    logger.error({ err: error }, "Failed to close BullMQ Redis");
  }

  // These connections are independent
  const remainingCleanup = await Promise.allSettled([closeDB(), closeRedis()]);

  remainingCleanup.forEach((result, index) => {
    const resource = ["MongoDB", "Application Redis"][index];

    if (result.status === "rejected") {
      cleanupFailed = true;
      logger.error({ err: result.reason }, `Failed to close ${resource}`);
    } else {
      logger.info(`${resource} closed successfully`);
    }
  });

  return !cleanupFailed;
};

const startServer = async () => {
  try {
    // Connect to infrastructure concurrently
    // Step 1: Connect MongoDB and application Redis
    await Promise.all([connectDB(), connectRedis()]);

    // Step 2: Explicitly establish BullMQ Redis connection
    await connectQueueRedis();

    // Step 3: Wait for BullMQ Queue readiness
    await taskQueue.waitUntilReady();

    logger.info("All infrastructure connections established.");
    // Register application event listeners
    registerTaskListeners();

    const PORT = env.PORT;

    const server = app.listen(PORT, () => {
      logger.info(`Server running on port ${PORT}`);
    });

    let isShuttingDown = false;

    const gracefulShutdown = async (signal) => {
      if (isShuttingDown) return;

      isShuttingDown = true;

      logger.info({ signal }, "Shutdown initiated");

      const shutdownTimeout = setTimeout(() => {
        logger.error("Shutdown timeout exceeded");
        process.exit(1);
      }, 10000);

      try {
        // Stop accepting new HTTP requests
        await new Promise((resolve, reject) => {
          server.close((error) => {
            if (error) reject(error);
            else resolve();
          });
        });

        logger.info("HTTP server closed");

        const cleanupSuccessful = await closeResources();

        clearTimeout(shutdownTimeout);

        if (!cleanupSuccessful) {
          logger.error("Application shutdown completed with cleanup errors");
          process.exit(1);
        }

        logger.info("Application shut down successfully");

        process.exit(0);
      } catch (error) {
        clearTimeout(shutdownTimeout);

        logger.error({ err: error }, "Graceful shutdown failed");

        process.exit(1);
      }
    };

    process.once("SIGINT", () => gracefulShutdown("SIGINT"));
    process.once("SIGTERM", () => gracefulShutdown("SIGTERM"));
  } catch (error) {
    logger.error({ err: error }, "Server startup failed");

    try {
      await closeResources();
    } catch (cleanupError) {
      logger.error({ err: cleanupError }, "Startup cleanup failed");
    } finally {
      process.exit(1);
    }
  }
};

startServer();
