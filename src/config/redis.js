import { createClient } from "redis";
import logger from "../utils/logger.js";
import env from "./env.js";

let hasConnected = false;

const client = createClient({
  url: env.REDIS_URL,

  socket: {
    connectTimeout: 5000,

    reconnectStrategy: (retries, cause) => {
      if (!hasConnected && retries >= 4) {
        logger.error(
          { err: cause, retries },
          "Redis initial connection retry limit exceeded"
        );
        return new Error(
          "Redis initial connection failed after maximum retries"
        );
      }

      const delay = Math.min(250 * 2 ** retries, 5000);

      logger.warn({ retries, delay }, "Retrying Redis connection");

      return delay;
    },
  },
});

client.on("error", (err) => {
  logger.error({ err }, "Redis error");
});

client.on("connect", () => {
  logger.info("Redis connecting...");
});

client.on("ready", () => {
  hasConnected = true;
  logger.info("Redis connection ready!");
});

client.on("reconnecting", () => {
  logger.warn("Redis reconnecting...");
});

const connectRedis = async () => {
  try {
    await client.connect();
    logger.info("Redis connected!");
  } catch (error) {
    logger.error(error, "Redis failed to connect");
    throw error;
  }
};

const closeRedis = async () => {
  try {
    if (client.isOpen) {
      // Gracefully close an established connection.
      if (client.isReady) {
        await client.quit();
      } else {
        // Force-close a connection that is still connecting/reconnecting.
        client.destroy();
      }

      logger.info("Redis disconnected!");
    }
  } catch (error) {
    logger.error({ err: error }, "Redis failed to disconnect");

    // Ensure an incomplete connection is not left open.
    if (client.isOpen) {
      client.destroy();
    }

    throw error;
  }
};

export { client, connectRedis, closeRedis };
