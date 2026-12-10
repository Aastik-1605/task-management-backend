import Task from "../models/task.model.js";
import {
  countNotificationsByRecipient,
  countUnreadNotifications,
  createNotification,
  findNotificationsByRecipient,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../repositories/notification.repository.js";

import {
  validateDeadlineJobState,
  isReminderWindowValid,
  isTaskOverdue,
} from "../utils/deadline-job.utils.js";

import { NOTIFICATION_TYPES } from "../models/notification.model.js";
import AppError from "../utils/AppError.js";
import logger from "../utils/logger.js";

const getValidatedDeadlineTask = async ({
  taskId,
  assignedTo,
  deadlineScheduleVersion,
}) => {
  const task = await Task.findById(taskId).select("_id title assignedTo dueDate status deadlineScheduleVersion");

  return validateDeadlineJobState(task, assignedTo, deadlineScheduleVersion);
};


const createTaskAssignmentNotification = async ({
  eventId,
  taskId,
  assignedTo,
}) => {
  // STEP 1: Retrieve the task
  const task = await Task.findById(taskId).select("title assignedTo");

  if (!task) {
    throw new AppError(
      `Task not found for notification: ${taskId}`,
      404,
      {},
      "TASK_NOT_FOUND"
    );
  }

  // STEP 2: Verify current assignment
  if (task.assignedTo?.toString() !== assignedTo) {
    logger.info(
      { eventId, taskId, assignedTo },
      "Assignment notification skipped because the task assignment has changed."
    );

    return {
      success: true,
      skipped: true,
      reason: "TASK_ASSIGNMENT_CHANGED",
    };
  }

  // STEP 3: Construct notification data
  const notificationData = {
    recipient: assignedTo,
    eventId,
    type: NOTIFICATION_TYPES.TASK_ASSIGNED,
    title: "New task assigned",
    message: `You have been assigned a new task: ${task.title}.`,
    resourceType: "TASK",
    resourceId: task._id,
  };

  // STEP 4: Persist notification
  try {
    const notification = await createNotification(notificationData);

    logger.info(
      {
        eventId,
        notificationId: notification._id,
        recipient: assignedTo,
      },
      "Task assignment notification created successfully."
    );

    return {
      success: true,
      notificationId: notification._id,
    };
  } catch (error) {
    if (error.code === 11000) {
      logger.info(
        { eventId, taskId },
        "Duplicate notification event detected. Skipping creation."
      );

      return {
        success: true,
        duplicate: true,
        eventId,
      };
    }
    throw error;
  }
};

const createTaskStatusChangedNotificaton = async ({
  eventId,
  taskId,
  assignedTo,
  previousStatus,
  newStatus
}) => {
  const task = await Task.findById(taskId).select("title");

  if (!task) {
    throw new AppError(
      `Task not found for notification: ${taskId}`,
      404,
      {},
      "TASK_NOT_FOUND"
    );
  }

  const notificationData = {
    recipient: assignedTo,
    eventId,
    type: NOTIFICATION_TYPES.TASK_STATUS_CHANGED,
    title: "Task status updated",
    message: `The status of your task "${task.title}" changed from ${previousStatus} to ${newStatus}.`,
    resourceType: "TASK",
    resourceId: task._id,
  };

  try {
    const notification = await createNotification(notificationData);

    logger.info(
      {
        eventId,
        notificationId: notification._id,
        recipient: assignedTo,
      },
      "Task status change notification created successfully."
    );

    return {
      success: true,
      notificationId: notification._id,
    };
  } catch (error) {
    if (error.code === 11000) {
      logger.info(
        { eventId, taskId },
        "Duplicate notification event detected. Skipping creation."
      );

      return {
        success: true,
        duplicate: true,
        eventId,
      };
    }

    throw error;
  }
};

const createTaskDeadlineReminderNotification = async ({
  eventId,
  taskId,
  assignedTo,
  deadlineScheduleVersion
}) => {

  const validationResult = await getValidatedDeadlineTask({
    taskId,
    assignedTo,
    deadlineScheduleVersion,
  });

  if (!validationResult.valid) {
    return {
      success: true,
      skipped: true,
      reason: validationResult.reason,
    };
  }

  const task = validationResult.task;

  if(!isReminderWindowValid(task.dueDate)){
    return {
      success: true,
      skipped: true,
      reason: "OUTSIDE_REMINDER_WINDOW",
    };
  }

  const notificationData = {
    recipient: assignedTo,
    eventId,
    type: NOTIFICATION_TYPES.TASK_DEADLINE_APPROACHING,
    title: "Task Deadline reminder",
    message: `You have a deadline approaching for task: ${task.title}.`,
    resourceType: "TASK",
    resourceId: task._id,
  };

  try {
    const notification = await createNotification(notificationData);

    logger.info(
      {
        eventId,
        notificationId: notification._id,
        recipient: assignedTo,
      },
      "Task deadline reminder notification created successfully."
    );

    return {
      success: true,
      notificationId: notification._id,
    };
  } catch (error) {
    if (error.code === 11000) {
      logger.info(
        { eventId, taskId },
        "Duplicate notification event detected. Skipping creation."
      );

      return {
        success: true,
        duplicate: true,
        eventId,
      };
    }
    throw error;
  }
};

const createTaskOverdueNotification = async ({
  eventId,
  taskId,
  assignedTo,
  deadlineScheduleVersion
}) => {
  
  const validationResult = await getValidatedDeadlineTask({
    taskId,
    assignedTo,
    deadlineScheduleVersion,
  });

  if(!validationResult.valid){
    return {
      success: true,
      skipped: true,
      reason: validationResult.reason,
    };
  }

  const task = validationResult.task;

  if(!isTaskOverdue(task.dueDate)){
    return {
      success: true,
      skipped: true,
      reason: "TASK_NOT_OVERDUE",
    };
  }

  const notificationData = {
    recipient: assignedTo,
    eventId,
    type: NOTIFICATION_TYPES.TASK_OVERDUE,
    title: "Task Overdue",
    message: `Your task: ${task.title} is overdue.`,
    resourceType: "TASK",
    resourceId: task._id,
  };

  try {
    const notification = await createNotification(notificationData);

    logger.info(
      {
        eventId,
        notificationId: notification._id,
        recipient: assignedTo,
      },
      "Task overdue notification created successfully."
    );

    return {
      success: true,
      notificationId: notification._id,
    };
  } catch (error) {
    if (error.code === 11000) {
      logger.info(
        { eventId, taskId },
        "Duplicate notification event detected. Skipping creation."
      );

      return {
        success: true,
        duplicate: true,
        eventId,
      };
    }
    throw error;
  }
};


const getNotificationsService = async (userId, pagination) => {
  const { page, limit } = pagination;

  // STEP 1: Retrieve notifications and total count
  const [notifications, totalNotifications] = await Promise.all([
    findNotificationsByRecipient(userId, { page, limit }),
    countNotificationsByRecipient(userId),
  ]);

  // STEP 2: Calculate pagination metadata
  const totalPages = Math.ceil(totalNotifications / limit);

  // STEP 3: Prepare response
  return {
    notifications,
    pagination: {
      page,
      limit,
      totalNotifications,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1 && totalPages > 0,
    },
  };
};

const getUnreadNotificationCountService = async (userId) => {
  return countUnreadNotifications(userId);
};

const markNotificationAsReadService = async (notificationId, userId) => {
  return await markNotificationAsRead(notificationId, userId);
};

const markAllNotificationsAsReadService = async (userId) => {
  return await markAllNotificationsAsRead(userId);
};

export {
  createTaskAssignmentNotification,
  createTaskStatusChangedNotificaton,
  createTaskDeadlineReminderNotification,
  createTaskOverdueNotification,
  getNotificationsService,
  getUnreadNotificationCountService,
  markNotificationAsReadService,
  markAllNotificationsAsReadService,
};
