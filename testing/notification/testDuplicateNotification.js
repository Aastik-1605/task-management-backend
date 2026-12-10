import { randomUUID } from "crypto";
import { addTaskJob } from "../../src/queues/task.producer.js";
import { taskQueue } from "../../src/queues/task.queue.js";
import { TASK_JOB_TYPES } from "../../src/queues/task.constants.js";
import { closeQueueRedisConnection } from "../../src/config/queueRedis.js";

const run = async () => {
  try {
    // Use an existing task and its actual assigned user
    const eventId = randomUUID();

    const payload = {
      eventId,
      taskId: "6b12f7a22e7f1494eff1b489",
      assignedTo: "6a8fce2be1680cac3badfbd0",
    };

    const job1 = await addTaskJob(
      TASK_JOB_TYPES.ASSIGNED,
      payload
    );

    const job2 = await addTaskJob(
      TASK_JOB_TYPES.ASSIGNED,
      payload
    );

    console.log("Duplicate notification test jobs queued:");
    console.log({
      eventId,
      job1: job1.id,
      job2: job2.id,
    });

  } catch (error) {
    console.error("Duplicate notification test failed:", error);
    process.exitCode = 1;
  } finally {
    await taskQueue.close();
    await closeQueueRedisConnection();
  }
};

run();