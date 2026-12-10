import eventEmitter from "./event.emitter.js";
import { TASK_EVENTS } from "./event.constants.js";
import { TASK_JOB_TYPES } from "../queues/task.constants.js";
import { addTaskJob } from "../queues/task.producer.js";
import logger from "../utils/logger.js";

const registerTaskListeners = () => {
  eventEmitter.on(TASK_EVENTS.ASSIGNED, async (eventData) => {
    try {
      const job = await addTaskJob(TASK_JOB_TYPES.ASSIGNED, eventData);

      logger.info(
        { taskId: eventData.taskId, jobId: job.id },
        "Task assignment job queued successfully"
      );
    } catch (error) {
      logger.error(
        error,
        "Failed to queue task assignment job"
      );
    }
  });

  eventEmitter.on(TASK_EVENTS.STATUS_CHANGED, async (eventData) => {
    try {
      const job = await addTaskJob(TASK_JOB_TYPES.STATUS_CHANGED, eventData);

      logger.info(
        { taskId: eventData.taskId, jobId: job.id },
        "Task status change job queued successfully"
      );
    } catch (error) {
      logger.error(
        error,
        "Failed to queue task status change job"
      );
    }
  });
};

export { registerTaskListeners };