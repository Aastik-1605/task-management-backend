import { taskQueue } from "../../src/queues/task.queue.js";
import { closeQueueRedisConnection } from "../../src/config/queueRedis.js";

const monitorQueue = async () => {
  try {
    const counts = await taskQueue.getJobCounts(
      "waiting",
      "active",
      "delayed",
      "completed",
      "failed"
    );

    console.log("\n========== TASK QUEUE MONITOR ==========\n");

    console.table({
      "Waiting Jobs": counts.waiting,
      "Active Jobs": counts.active,
      "Delayed Jobs": counts.delayed,
      "Completed Jobs": counts.completed,
      "Failed Jobs": counts.failed,
    });

    console.log("\n========================================\n");
  } catch (error) {
    console.error("Queue monitoring failed:", error);
    process.exitCode = 1;
  } finally {
    await taskQueue.close();
    await closeQueueRedisConnection();
  }
};

monitorQueue();