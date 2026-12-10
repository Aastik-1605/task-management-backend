import { createClient } from 'redis';
import logger from  '../utils/logger.js';
import env from './env.js';

const client = createClient({
  url: env.REDIS_URL,
});

client.on("error", (err) => {
  logger.error({ err }, "Redis error");
});

client.on("connect", () => {
  logger.info("Redis connecting...");
});

client.on("ready", () => {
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
}

const closeRedis = async () => {
  try {
    if(client.isOpen){
      await client.quit();
      logger.info("Redis disconnected!");
    }
  } catch (error) {
    logger.error(error, "Redis failed to disconnect")
  }
}

export {client, connectRedis, closeRedis};
