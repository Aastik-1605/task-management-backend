const REMINDER_BEFORE_DEADLINE =  24 * 60 * 60 * 1000;

const hasValidDueDate = (dueDate) => {
  if (!dueDate) return false;

  const deadlineTime = new Date(dueDate).getTime();

  return Number.isFinite(deadlineTime);
};

const validateDeadlineJobState = (task, assignedTo, deadlineScheduleVersion) => {

  if (!task) {
    return {
      valid: false,
      skipped: true,
      reason: "TASK_NOT_FOUND",
    };
  }

  if(!task.assignedTo || task.assignedTo.toString() !== assignedTo){
    return {
      valid: false,
      skipped: true,
      reason: "ASSIGNEE_CHANGED",
    };
  }

  if (task.status === "done") {
    return {
      valid: false,
      skipped: true,
      reason: "TASK_ALREADY_COMPLETED",
    };
  }

  if(task.deadlineScheduleVersion !== deadlineScheduleVersion){
    return {
      valid: false,
      skipped: true,
      reason: "SCHEDULE_VERSION_MISMATCH",
    };
  }

  if(!hasValidDueDate(task.dueDate)){
    return {
      valid: false,
      skipped: true,
      reason: "INVALID_DUE_DATE",
    }
  }

  return {
    valid: true,
    task,
  };
};

const isReminderWindowValid = (dueDate) => {
  const currentTime = Date.now();
  const deadlineTime = new Date(dueDate).getTime();
  const reminderStartTime = deadlineTime - REMINDER_BEFORE_DEADLINE;

  if (!Number.isFinite(deadlineTime)) return false;

  return currentTime >= reminderStartTime && currentTime < deadlineTime;
};

const isTaskOverdue = (dueDate) => {
  const currentTime = Date.now();
  const deadlineTime = new Date(dueDate).getTime();
  
  if (!Number.isFinite(deadlineTime)) return false;

  return currentTime >= deadlineTime;
};

export { 
  validateDeadlineJobState, 
  isReminderWindowValid, 
  isTaskOverdue, 
  hasValidDueDate 
};
