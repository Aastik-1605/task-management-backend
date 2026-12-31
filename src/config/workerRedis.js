import { createClient } from "redis";
import { createNodeRedisClient } from "bullmq";
import env from "./env.js";
import logger from "../utils/logger.js";

let hasConnected = false;

const rawClient = createClient({
  url: env.REDIS_URL,

  socket: {
    connectTimeout: 5000,

    reconnectStrategy: (retries, cause) => {
      // Bound retries only before the first successful connection.
      if (!hasConnected && retries >= 4) {
        logger.error(
          { err: cause, retries },
          "Worker Redis initial connection retry limit exceeded"
        );

        return new Error(
          "Worker Redis initial connection failed after maximum retries"
        );
      }

      const delay = Math.min(250 * 2 ** retries, 5000);

      logger.warn(
        { retries, delay, err: cause },
        "Worker Redis reconnecting"
      );

      return delay;
    },
  },
});

rawClient.on("ready", () => {
  hasConnected = true;
  logger.info("Worker Redis connection ready!");
});

rawClient.on("error", (error) => {
  logger.error({ err: error }, "Worker Redis connection error");
});

rawClient.on("connect", () => {
  logger.info("Worker Redis connecting...");
});

rawClient.on("reconnecting", () => {
  logger.warn("Worker Redis reconnecting...");
});

// BullMQ adapter
const workerRedisConnection = createNodeRedisClient(rawClient);

const closeWorkerRedisConnection = async () => {
  try {
    if (rawClient.isOpen) {
      if (rawClient.isReady) {
        await workerRedisConnection.quit();
      } else {
        rawClient.destroy();
      }

      logger.info("Worker Redis connection closed.");
    }
  } catch (error) {
    logger.error(
      { err: error },
      "Worker Redis connection cleanup failed"
    );

    if (rawClient.isOpen) {
      rawClient.destroy();
    }

    throw error;
  }
};

export default workerRedisConnection;
export { closeWorkerRedisConnection };