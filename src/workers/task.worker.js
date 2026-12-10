import { Worker, UnrecoverableError } from "bullmq";
import queueRedisConnection, {
  closeQueueRedisConnection,
} from "../config/queueRedis.js";

import { connectDB, closeDB } from "../config/db.js";
import { TASK_QUEUE_NAME } from "../queues/task.constants.js";
import { processTaskJob } from "./processors/task.processor.js";
import logger from "../utils/logger.js";

const startWorker = async () => {
  let taskWorker;

  try {
    // Step 1: Connect to MongoDB
    await connectDB();

    logger.info("Worker MongoDB connection established.");

    // Step 2: Initialize BullMQ Worker
    taskWorker = new Worker(TASK_QUEUE_NAME, processTaskJob, {
      connection: queueRedisConnection,
      concurrency: 5,
    });

    // Step 3: Register worker event listeners

    taskWorker.on("completed", (job, result) => {
      logger.info({ jobId: job.id, result }, "Worker completed job");
    });

    taskWorker.on("failed", (job, error) => {
      if (!job) {
        logger.error({ error }, "Worker failed without job context");
        return;
      }

      const isPermanentlyFailed =
        error instanceof UnrecoverableError ||
        job.attemptsMade >= (job.opts.attempts ?? 1);

      if (isPermanentlyFailed) {
        logger.error(
          {
            jobId: job.id,
            jobName: job.name,
            attemptsMade: job.attemptsMade,
            failedReason: job.failedReason,
            errorMessage: error.message,
          },
          "Job permanently failed"
        );
      } else {
        logger.warn(
          {
            jobId: job.id,
            jobName: job.name,
            attemptsMade: job.attemptsMade,
            maxAttempts: job.opts.attempts ?? 1,
            errorMessage: error.message,
          },
          "Job failed. Retry will be attempted."
        );
      }
    });

    taskWorker.on("error", (error) => {
      logger.error({ error }, "BullMQ worker error");
    });

    logger.info(`Worker listening to queue: ${TASK_QUEUE_NAME}`);

    // Step 4: Graceful shutdown
    let isShuttingDown = false;

    const shutdown = async (signal) => {
      if (isShuttingDown) return;

      isShuttingDown = true;

      logger.info({ signal }, "Worker shutdown initiated");

      try {
        await taskWorker.close();
        await closeQueueRedisConnection();
        await closeDB();

        logger.info("Worker shut down successfully");

        process.exit(0);
      } catch (error) {
        logger.error({ error }, "Worker shutdown failed");
        process.exit(1);
      }
    };

    process.once("SIGINT", () => shutdown("SIGINT"));
    process.once("SIGTERM", () => shutdown("SIGTERM"));

  } catch (error) {
    logger.error({ error }, "Worker startup failed");

    // Clean up partially initialized resources
    try {
      if (taskWorker) {
        await taskWorker.close();
      }

      await closeQueueRedisConnection();
      await closeDB();

    } catch (shutdownError) {
      logger.error(
        { error: shutdownError },
        "Resource cleanup failed during worker startup failure"
      );
    }

    process.exit(1);
  }
};

startWorker();