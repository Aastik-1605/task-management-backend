import { Worker, UnrecoverableError } from "bullmq";
import { createClient } from "redis";

import workerRedisConnection, {
  closeWorkerRedisConnection,
} from "../config/workerRedis.js";

import { connectDB, closeDB } from "../config/db.js";
import { TASK_QUEUE_NAME } from "../queues/task.constants.js";
import { processTaskJob } from "./processors/task.processor.js";
import env from "../config/env.js";
import logger from "../utils/logger.js";

const RESTART_DELAY = 3000;

let taskWorker = null;
let redisMonitor = null;
let isShuttingDown = false;
let redisWasDisconnected = false;
let restartPromise = null;

/*
 * Independent Redis monitor.
 * Detects Redis disconnections and recovery.
 */
const createRedisMonitor = () => {
  const monitor = createClient({
    url: env.REDIS_URL,
    socket: {
      connectTimeout: 5000,
      reconnectStrategy: (retries) => {
        const delay = Math.min(250 * 2 ** retries, 5000);

        logger.warn({ retries, delay }, "Redis monitor reconnecting");

        return delay;
      },
    },
  });

  monitor.on("error", (error) => {
    logger.error({ err: error }, "Redis monitor connection error");
  });

  monitor.on("reconnecting", () => {
    redisWasDisconnected = true;

    logger.warn("Redis monitor detected a disconnection");
  });

  monitor.on("ready", () => {
    logger.info("Redis monitor connection ready");

    if (redisWasDisconnected && !isShuttingDown) {
      redisWasDisconnected = false;

      logger.warn("Redis recovered. Scheduling BullMQ worker recreation.");

      restartWorker();
    }
  });

  return monitor;
};

// Register BullMQ worker event listeners.

const registerWorkerListeners = (worker) => {
  worker.on("completed", (job, result) => {
    logger.info({ jobId: job.id, result }, "Worker completed job");
  });

  worker.on("failed", (job, error) => {
    if (!job) {
      logger.error({ err: error }, "Worker failed without job context");
      return;
    }

    const isPermanentlyFailed =
      error instanceof UnrecoverableError ||
      job.attemptsMade >= (job.opts.attempts ?? 1);

    logger[isPermanentlyFailed ? "error" : "warn"](
      {
        jobId: job.id,
        jobName: job.name,
        attemptsMade: job.attemptsMade,
        errorMessage: error.message,
      },
      isPermanentlyFailed
        ? "Job permanently failed"
        : "Job failed. Retry will be attempted."
    );
  });

  worker.on("error", (error) => {
    logger.error({ err: error }, "BullMQ worker error");
  });
};

// Create a fresh BullMQ worker.
const WORKER_STARTUP_TIMEOUT = 10000;

const createWorker = async () => {
  const worker = new Worker(TASK_QUEUE_NAME, processTaskJob, {
    connection: workerRedisConnection,
    concurrency: 5,
  });

  registerWorkerListeners(worker);

  let startupTimeout;

  try {
    await Promise.race([
      worker.waitUntilReady(),

      new Promise((_, reject) => {
        startupTimeout = setTimeout(() => {
          reject(
            new Error(
              "BullMQ Worker startup timed out: Redis connection unavailable"
            )
          );
        }, WORKER_STARTUP_TIMEOUT);
      }),
    ]);

    logger.info("BullMQ Worker connection established.");
    logger.info(`Worker listening to queue: ${TASK_QUEUE_NAME}`);

    return worker;
  } catch (error) {
    logger.error({ err: error }, "BullMQ worker initialization failed");

    await worker.close(true).catch((closeError) => {
      logger.error(
        { err: closeError },
        "Failed to close partially initialized worker"
      );
    });

    throw error;
  } finally {
    clearTimeout(startupTimeout);
  }
};

// Recreate BullMQ worker after Redis recovery.

const restartWorker = () => {
  if (restartPromise || isShuttingDown) {
    return restartPromise;
  }

  restartPromise = (async () => {
    while (!isShuttingDown) {
      try {
        logger.warn("Starting BullMQ worker recovery");

        if (taskWorker) {
          await taskWorker.close(true);
          taskWorker = null;

          logger.info("Previous BullMQ worker closed.");
        }

        await new Promise((resolve) => setTimeout(resolve, RESTART_DELAY));

        if (isShuttingDown) break;

        taskWorker = await createWorker();

        logger.info("BullMQ worker recovery completed successfully.");

        break;
      } catch (error) {
        logger.error({ err: error }, "Worker recovery failed. Retrying.");

        await new Promise((resolve) => setTimeout(resolve, RESTART_DELAY));
      }
    }
  })().finally(() => {
    restartPromise = null;
  });

  return restartPromise;
};

// Graceful process shutdown.

const shutdown = async (signal) => {
  if (isShuttingDown) return;

  isShuttingDown = true;

  logger.info({ signal }, "Worker shutdown initiated");

  const cleanupOperations = [];

  if (taskWorker) {
    cleanupOperations.push(
      taskWorker.close().catch((error) => {
        logger.error({ err: error }, "BullMQ worker shutdown failed");
      })
    );
  }

  if (redisMonitor?.isOpen) {
    cleanupOperations.push(
      redisMonitor.quit().catch((error) => {
        logger.error({ err: error }, "Redis monitor shutdown failed");
      })
    );
  }

  cleanupOperations.push(
    closeWorkerRedisConnection().catch((error) => {
      logger.error({ err: error }, "Worker Redis shutdown failed");
    })
  );

  cleanupOperations.push(
    closeDB().catch((error) => {
      logger.error({ err: error }, "MongoDB shutdown failed");
    })
  );

  await Promise.allSettled(cleanupOperations);

  logger.info("Worker shutdown completed.");
};

// Application startup.

const startWorker = async () => {
  try {
    // 1. Connect MongoDB
    await connectDB();

    logger.info("Worker MongoDB connection established.");

    // 2. Initialize BullMQ Worker.
    // BullMQ will establish and verify its Redis connection.
    taskWorker = await createWorker();

    logger.info("Worker startup completed.");
  } catch (error) {
    logger.error({ err: error }, "Worker startup failed");

    try {
      await shutdown("STARTUP_FAILURE");
    } finally {
      process.exit(1);
    }
  }
};

process.once("SIGINT", () => {
  shutdown("SIGINT").finally(() => process.exit(0));
});

process.once("SIGTERM", () => {
  shutdown("SIGTERM").finally(() => process.exit(0));
});

startWorker();
