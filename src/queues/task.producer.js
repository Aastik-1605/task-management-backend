import { taskQueue } from "./task.queue.js";

const addTaskJob = async (jobName, data, options = {}) => {
  try {
    const job = await taskQueue.add(jobName, data, {
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 1000,
      },
      
      // Retain failed jobs for troubleshooting
      removeOnFail: {
        age: 7 * 24 * 3600,
        count: 1000,
      },

      // Retain completed jobs for a shorter period
      removeOnComplete: {
        age: 24 * 3600,
        count: 500,
      },
      
      ...options,
    });

    return job;
  } catch (error) {
    throw new Error(`Failed to add job to task queue: ${error.message}`, {
      cause: error,
    });
  }
};

const removeTaskJob = async (jobId) => {
  try {
    const job = await taskQueue.getJob(jobId);

    if(!job){
      return false;
    }

    await job.remove();

    return true;
  } catch (error) {
     // An active job may be locked by a worker and cannot be removed.
     throw new Error(
      `Failed to remove task job ${jobId}: ${error.message}`,
      { cause: error }
    );
  }
}

export { addTaskJob, removeTaskJob };
