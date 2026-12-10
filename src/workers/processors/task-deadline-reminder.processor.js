import logger from "../../utils/logger.js";
import { UnrecoverableError } from "bullmq";
import { createTaskDeadlineReminderNotification } from "../../services/notification.service.js";

const processTaskDeadlineReminderJob = async (job) => {
  const data = job?.data;

  // Validate payload object
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new UnrecoverableError("Invalid task deadline reminder job payload.");
  }

  const { eventId, taskId, assignedTo, deadlineScheduleVersion } = data;

  if (
    typeof eventId !== "string" ||
    !eventId.trim() ||
    typeof taskId !== "string" ||
    !taskId.trim() ||
    typeof assignedTo !== "string" ||
    !assignedTo.trim()
  ) {
    throw new UnrecoverableError("Invalid task deadline reminder job payload.");
  }

  if (
    !Number.isInteger(deadlineScheduleVersion) ||
    deadlineScheduleVersion < 0
  ) {
    throw new UnrecoverableError("Invalid deadline schedule version.");
  }

  logger.info(
    { jobId: job.id, eventId, taskId, assignedTo, deadlineScheduleVersion },
    "Processing task deadline reminder notification"
  );

  return createTaskDeadlineReminderNotification({
    eventId,
    taskId,
    assignedTo,
    deadlineScheduleVersion,
  });
};

export { processTaskDeadlineReminderJob };
