import { Queue } from "bullmq";
import queueRedisConnection from "../config/queueRedis.js";
import { TASK_QUEUE_NAME } from "./task.constants.js";

const taskQueue = new Queue(TASK_QUEUE_NAME, {
  connection: queueRedisConnection,
});

export { taskQueue };