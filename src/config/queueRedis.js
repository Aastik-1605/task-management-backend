import { createClient } from "redis";
import { createNodeRedisClient } from "bullmq";
import env from "./env.js";
import logger from "../utils/logger.js";

const rawClient = createClient({
  url: env.REDIS_URL,
});

rawClient.on("error", (err) => {
  logger.error({ err }, "BullMQ Redis connection error");
});

rawClient.on("ready", () => {
  logger.info("BullMQ Redis connection ready!");
});

const queueRedisConnection = createNodeRedisClient(rawClient);

const closeQueueRedisConnection = async () => {
  if (rawClient.isOpen) {
    await queueRedisConnection.quit();
    logger.info("BullMQ Redis connection closed.");
  }
};

export default queueRedisConnection;

export { closeQueueRedisConnection };