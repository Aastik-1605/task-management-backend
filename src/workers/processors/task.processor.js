import { UnrecoverableError } from "bullmq";
import logger from "../../utils/logger.js";
import { TASK_JOB_TYPES } from "../../queues/task.constants.js";
import { processTaskAssignmentJob } from "./task-assignment.processor.js";
import { processTaskDeadlineReminderJob } from "./task-deadline-reminder.processor.js";
import { processTaskOverdueJob } from "./task-overdue.processor.js";
import { processTaskStatusChangeJob } from "./task-status-changed.processor.js";

const processTaskJob = async (job) => {
  logger.info(
    {
      jobId: job.id,
      jobName: job.name,
    },
    "Task job processing started"
  );

  switch (job.name) {
    case TASK_JOB_TYPES.ASSIGNED:
      return await processTaskAssignmentJob(job);

    case TASK_JOB_TYPES.DEADLINE_REMINDER:
      return await processTaskDeadlineReminderJob(job);

    case TASK_JOB_TYPES.OVERDUE:
      return await processTaskOverdueJob(job);

    case TASK_JOB_TYPES.STATUS_CHANGED:
      return await processTaskStatusChangeJob(job);

    default:
      logger.error(
        {
          jobId: job.id,
          jobName: job.name,
        },
        "Unsupported task job type"
      );

      throw new UnrecoverableError(`Unsupported task job type: ${job.name}`);
  }
};

export { processTaskJob };
