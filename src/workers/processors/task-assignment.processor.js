import logger from "../../utils/logger.js";
import { UnrecoverableError } from "bullmq";
import { createTaskAssignmentNotification  } from "../../services/notification.service.js";

const processTaskAssignmentJob = async (job) => {
  const data = job?.data;

  // Validate payload object
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new UnrecoverableError("Invalid task assignment job payload.");
  }

  const { eventId, taskId, assignedTo } = data;

  // Validate required fields
  if (
    typeof eventId !== "string" ||
    !eventId.trim() ||
    typeof taskId !== "string" ||
    !taskId.trim() ||
    typeof assignedTo !== "string" ||
    !assignedTo.trim()
  ) {
    throw new UnrecoverableError("Invalid task assignment job payload.");
  }

  logger.info(
    { jobId: job.id, eventId, taskId, assignedTo },
    "Processing task assignment notification"
  );

  try {
    return await createTaskAssignmentNotification({
      eventId,
      taskId,
      assignedTo,
    });
  } catch (error) {
    if (error.code === "TASK_NOT_FOUND") {
      throw new UnrecoverableError(error.message);
    }
  
    throw error;
  }
};

export { processTaskAssignmentJob };