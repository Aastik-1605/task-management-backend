import { createClient } from "redis";
import { createNodeRedisClient } from "bullmq";
import env from "./env.js";
import logger from "../utils/logger.js";

const rawClient = createClient({
  url: env.REDIS_URL,

  socket: {
    connectTimeout: 10000,

    // Keep retrying until Redis becomes available.
    reconnectStrategy: (retries, cause) => {
      const delay = Math.min(500 * 2 ** retries, 5000);

      logger.warn(
        { retries, delay, err: cause },
        "BullMQ Redis reconnecting"
      );

      return delay;
    },
  },
});

rawClient.on("error", (error) => {
  logger.error(
    { err: error },
    "BullMQ Redis connection error"
  );
});

rawClient.on("connect", () => {
  logger.info("BullMQ Redis connecting...");
});

rawClient.on("ready", () => {
  logger.info("BullMQ Redis connection ready!");
});

rawClient.on("reconnecting", () => {
  logger.warn("BullMQ Redis reconnecting...");
});

const queueRedisConnection = createNodeRedisClient(rawClient);

let connectionPromise = null;

const connectQueueRedis = async () => {
  if (rawClient.isReady) return;

  if (!connectionPromise) {
    connectionPromise = (async () => {
      if (!rawClient.isOpen) {
        await rawClient.connect();
      } else {
        await new Promise((resolve) => {
          if (rawClient.isReady) {
            resolve();
            return;
          }

          rawClient.once("ready", resolve);
        });
      }
    })().finally(() => {
      connectionPromise = null;
    });
  }

  await connectionPromise;
};

const closeQueueRedisConnection = async () => {
  if (!rawClient.isOpen) return;

  try {
    if (rawClient.isReady) {
      await queueRedisConnection.quit();
    } else {
      rawClient.destroy();
    }

    logger.info("BullMQ Redis connection closed.");
  } catch (error) {
    logger.error(
      { err: error },
      "Failed to close BullMQ Redis connection"
    );

    if (rawClient.isOpen) {
      rawClient.destroy();
    }

    throw error;
  }
};

export default queueRedisConnection;

export {
  connectQueueRedis,
  closeQueueRedisConnection,
};