import logger from "../../utils/logger.js";
import { UnrecoverableError } from "bullmq";
import { createTaskOverdueNotification } from "../../services/notification.service.js";

const processTaskOverdueJob = async (job) => {
  const data = job?.data;

  // Validate payload object
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new UnrecoverableError("Invalid task overdue job payload.");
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
    throw new UnrecoverableError("Invalid task overdue job payload.");
  }

  if (
    !Number.isInteger(deadlineScheduleVersion) ||
    deadlineScheduleVersion < 0
  ) {
    throw new UnrecoverableError("Invalid deadline schedule version.");
  }

  logger.info(
    { jobId: job.id, eventId, taskId, assignedTo, deadlineScheduleVersion },
    "Processing task overdue notification"
  );

  return createTaskOverdueNotification({
    eventId,
    taskId,
    assignedTo,
    deadlineScheduleVersion,
  });

};

export { processTaskOverdueJob };