import { randomUUID } from "crypto";
import { addTaskJob } from "../../src/queues/task.producer.js";
import { taskQueue } from "../../src/queues/task.queue.js";
import { TASK_JOB_TYPES } from "../../src/queues/task.constants.js";
import { closeQueueRedisConnection } from "../../src/config/queueRedis.js";

const run = async () => {
  try {
    const job = await addTaskJob(TASK_JOB_TYPES.ASSIGNED, {
      eventId: randomUUID(),
    
      // Valid ObjectId format, but task does not exist
      taskId: "000000000000000000000001",
    
      assignedTo: "000000000000000000000002",
    });

    console.log("Retry test job queued:", job.id);
  } catch (error) {
    console.error("Failed to queue retry test job:", error);
    process.exitCode = 1;
  } finally {
    await taskQueue.close();
    await closeQueueRedisConnection();
  }
};

run();