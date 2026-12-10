import { addTaskJob, removeTaskJob } from "../queues/task.producer.js";
import { TASK_JOB_TYPES } from "../queues/task.constants.js";
import logger from "../utils/logger.js";

const REMINDER_BEFORE_DEADLINE = 24 * 60 * 60 * 1000;

const getDeadlineJobIds = (taskId, version) => ({
  reminderJobId: `task-${taskId}-reminder-v${version}`,
  overdueJobId: `task-${taskId}-overdue-v${version}`,
});

const scheduleTaskDeadlines = async (task) => {
  const taskId = task._id.toString();
  const assignedTo = task.assignedTo?.toString();
  const dueDate = task.dueDate ? new Date(task.dueDate) : null;
  const version = task.deadlineScheduleVersion ?? 0;

  const reminderEventId = `task:${taskId}:deadline-reminder:v${version}`;

  const overdueEventId = `task:${taskId}:overdue:v${version}`;

  if (!assignedTo || !dueDate || task.status === "done") {
    return;
  }

  if (Number.isNaN(dueDate.getTime())) {
    throw new Error(`Invalid due date for task ${taskId}`);
  }

  const now = Date.now();
  const deadlineTime = dueDate.getTime();

  const { reminderJobId, overdueJobId } = getDeadlineJobIds(taskId, version);

  if (deadlineTime <= now) {
    await addTaskJob(
      TASK_JOB_TYPES.OVERDUE,
      {
        eventId: overdueEventId,
        taskId,
        assignedTo,
        deadlineScheduleVersion: version,
        dueDate: dueDate.toISOString(),
      },
      {
        jobId: overdueJobId,
        delay: 0,
      }
    );

    logger.info(
      { taskId, assignedTo, jobId: overdueJobId },
      "Immediate overdue job scheduled"
    );

    return;
  }

  const reminderDelay = Math.max(
    deadlineTime - now - REMINDER_BEFORE_DEADLINE,
    0
  );
  const overdueDelay = Math.max(deadlineTime - now, 0);

  await addTaskJob(
    TASK_JOB_TYPES.DEADLINE_REMINDER,
    {
      eventId: reminderEventId,
      taskId,
      assignedTo,
      deadlineScheduleVersion: version,
      dueDate: dueDate.toISOString(),
    },
    {
      jobId: reminderJobId,
      delay: reminderDelay,
    }
  );

  logger.info(
    { taskId, assignedTo, jobId: reminderJobId },
    "Reminder job scheduled"
  );

  await addTaskJob(
    TASK_JOB_TYPES.OVERDUE,
    {
      eventId: overdueEventId,
      taskId,
      assignedTo,
      deadlineScheduleVersion: version,
      dueDate: dueDate.toISOString(),
    },
    {
      jobId: overdueJobId,
      delay: overdueDelay,
    }
  );

  logger.info(
    { taskId, assignedTo, jobId: overdueJobId },
    "Overdue job scheduled"
  );
};

const cancelTaskDeadlines = async (taskId, version) => {
  const { reminderJobId, overdueJobId } = getDeadlineJobIds(taskId, version);

  const [reminderRemoved, overdueRemoved] = await Promise.all([
    removeTaskJob(reminderJobId),
    removeTaskJob(overdueJobId),
  ]);

  logger.info(
    {
      taskId,
      version,
      reminderRemoved,
      overdueRemoved,
    },
    "Task deadline jobs cancellation completed"
  );

  return {
    reminderRemoved,
    overdueRemoved,
  };
};

export { scheduleTaskDeadlines, cancelTaskDeadlines };
