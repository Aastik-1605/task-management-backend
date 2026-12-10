import { addTaskJob } from "../../src/queues/task.producer.js";
import { taskQueue } from "../../src/queues/task.queue.js";

const testQueue = async () => {
  try {
    const job = await addTaskJob(
      "graceful-shutdown-test",
      {
        message: "Testing graceful shutdown handling",
      },
      {
        jobId: `graceful-shutdown-${Date.now()}`,
      }
    );

    console.log("Job submitted successfully!");

    console.log({
      id: job.id,
      name: job.name,
      state: await job.getState(),
    });
  } catch (error) {
    console.error("Queue test failed:", error);
  } finally {
    await taskQueue.close();
  }
};

testQueue();