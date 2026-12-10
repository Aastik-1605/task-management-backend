import logger from "../../utils/logger.js";
import { UnrecoverableError } from "bullmq";
import { createTaskStatusChangedNotificaton } from "../../services/notification.service.js";

const processTaskStatusChangeJob = async (job) => {
  const data = job?.data;

  // Validate payload object
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new UnrecoverableError("Invalid task status change job payload.");
  }

  const { eventId, taskId, assignedTo, previousStatus, newStatus } = data;

  // Validate required fields
  if (
    typeof eventId !== "string" ||
    !eventId.trim() ||
    typeof taskId !== "string" ||
    !taskId.trim() ||
    typeof assignedTo !== "string" ||
    !assignedTo.trim() ||
    typeof previousStatus !== "string" ||
    !previousStatus.trim() ||
    typeof newStatus !== "string" ||
    !newStatus.trim()
  ) {
    throw new UnrecoverableError("Invalid task status change job payload.");
  }

  logger.info(
    { jobId: job.id, eventId, taskId, assignedTo },
    "Processing task status change notification"
  );

  try {
    return await createTaskStatusChangedNotificaton({
      eventId,
      taskId,
      assignedTo,
      previousStatus,
      newStatus,
    });
  } catch (error) {
    if (error.code === "TASK_NOT_FOUND") {
      throw new UnrecoverableError(error.message);
    }
  
    throw error;
  }
};

export { processTaskStatusChangeJob };
