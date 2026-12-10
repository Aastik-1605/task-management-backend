import {
  createTask,
  findTaskById,
  findVisibleTaskByUser,
  updateTaskById,
  updateVisibleTaskByUser,
  deleteTaskById,
  deleteTaskByCreator,
  findEligibleAssignee,
  updateTaskAssignment,
  transitionTaskStatus,
  findTasksCreatedOrAssignedToUser,
  findAllTasks,
  countTasksCreatedOrAssignedToUser,
  countAllTasks,
} from "../repositories/task.repository.js";

import { serializeTask, validateDueDate } from "../utils/task.utils.js";
import { client } from "../config/redis.js";

import {
  buildTaskListCacheKey,
  getTaskCacheVersion,
  invalidateTaskListCache,
} from "../utils/task-cache.utils.js";

import {
  scheduleTaskDeadlines,
  cancelTaskDeadlines,
} from "./task-deadline.service.js";

import { canTransitionTaskStatus } from "../utils/task-workflow.utils.js";

import eventEmitter from "../events/event.emitter.js";
import { TASK_EVENTS } from "../events/event.constants.js";
import { randomUUID } from "node:crypto";
import AppError from "../utils/AppError.js";
import logger from "../utils/logger.js";

const createTaskService = async (taskData, userId) => {
  // Validate dueDate
  validateDueDate(taskData.dueDate);

  // Save task in MongoDB
  const task = await createTask({
    ...taskData,
    createdBy: userId,
  });

  if (!task) {
    return null;
  }

  // Invalidate task-list cache
  try {
    await invalidateTaskListCache();
  } catch (error) {
    logger.error(
      error,
      "Task created successfully, but cache invalidation failed."
    );
  }

  return task;
};

const getTaskService = async (taskId, userId, role) => {
  let task;

  if (role === "admin") {
    task = await findTaskById(taskId);
  } else {
    task = await findVisibleTaskByUser(taskId, userId);
  }

  if (!task) {
    return null;
  }

  return serializeTask(task);
};

const updateTaskService = async (taskId, userId, role, taskData) => {
  const updateData = {};
  const allowedFields = ["title", "description", "priority", "dueDate", "tags"];

  for (const field of allowedFields) {
    if (taskData[field] !== undefined) {
      updateData[field] = taskData[field];
    }
  }

  // Validate dueDate
  validateDueDate(updateData.dueDate);

  const affectsScheduling = updateData.dueDate !== undefined;

  let previousVersion = null;

  if (affectsScheduling) {
    let existingTask;

    if (role === "admin") {
      existingTask = await findTaskById(taskId);
    } else {
      existingTask = await findVisibleTaskByUser(taskId, userId);
    }

    if (!existingTask) {
      return null;
    }

    previousVersion = existingTask.deadlineScheduleVersion;
  }

  let task;

  if (role === "admin") {
    task = await updateTaskById(taskId, updateData, affectsScheduling);
  } else {
    task = await updateVisibleTaskByUser(
      taskId,
      userId,
      updateData,
      affectsScheduling
    );
  }

  if (!task) {
    return null;
  }

  const newVersion = task.deadlineScheduleVersion;

  if (affectsScheduling) {
    try {
      await cancelTaskDeadlines(taskId, previousVersion);
      await scheduleTaskDeadlines(task);
    } catch (error) {
      logger.error(
        { err: error, taskId, previousVersion, newVersion },
        "Task updated successfully, but deadline scheduling failed."
      );
    }
  }

  // Invalidate task-list cache
  try {
    await invalidateTaskListCache();
  } catch (error) {
    logger.error(
      error,
      "Task updated successfully, but cache invalidation failed."
    );
  }

  return serializeTask(task);
};

const deleteTaskService = async (taskId, userId, role) => {
  //Fetch Task before deleting and capture deadlineScheduleVersion
  let existingTask;

  if (role === "admin") {
    existingTask = await findTaskById(taskId);
  } else {
    existingTask = await findVisibleTaskByUser(taskId, userId);
  }

  if (!existingTask) return false;

  const previousVersion = existingTask.deadlineScheduleVersion;

  // Delete task from MongoDB
  let deletedTask;

  if (role === "admin") {
    deletedTask = await deleteTaskById(taskId);
  } else {
    deletedTask = await deleteTaskByCreator(taskId, userId);
  }

  if (!deletedTask) return false;

  try {
    await cancelTaskDeadlines(taskId, previousVersion);
  } catch (error) {
    logger.error(
      { err: error, taskId, previousVersion },
      "Task deleted successfully, but deadline job cancellation failed."
    );
  }

  // Invalidate task-list cache
  try {
    await invalidateTaskListCache();
  } catch (error) {
    logger.error(
      error,
      "Task deleted successfully, but cache invalidation failed."
    );
  }

  return true;
};

const assignTaskService = async (taskId, assignedTo) => {
  const MAX_ATTEMPTS = 3;

  // Validate requested assignee
  if (assignedTo !== null) {
    const assignee = await findEligibleAssignee(assignedTo);

    if (!assignee) {
      throw new AppError("Assignee does not exist or is not eligible.", 400);
    }
  }

  let task;
  let previousAssigneeId;
  let previousVersion;
  let assignmentChanged = false;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    // Fetch the latest task on every attempt
    task = await findTaskById(taskId);

    if (!task) {
      throw new AppError("Task not found.", 404);
    }

    previousAssigneeId = task.assignedTo?.toString() ?? null;
    previousVersion = task.deadlineScheduleVersion;

    // No actual assignment change: no update needed
    const requestedAssigneeId = assignedTo?.toString() ?? null;

    if (previousAssigneeId === requestedAssigneeId) {
      assignmentChanged = false;
      break;
    }
    // Attempt conditional atomic update
    task = await updateTaskAssignment(
      taskId,
      assignedTo,
      previousAssigneeId,
      previousVersion
    );

    if (task) {
      assignmentChanged = true;
      break;
    }

    logger.warn(
      { taskId, attempt },
      "Task assignment conflict detected. Retrying."
    );

    if (attempt === MAX_ATTEMPTS) {
      throw new AppError(
        "Task assignment could not be completed due to concurrent updates. Please retry.",
        409
      );
    }
  }

  // Emit assignment event only after successful assignment
  const currentAssigneeId = task.assignedTo?.toString() ?? null;

  if (assignmentChanged && currentAssigneeId) {
    eventEmitter.emit(TASK_EVENTS.ASSIGNED, {
      eventId: randomUUID(),
      taskId: task._id.toString(),
      assignedTo: currentAssigneeId,
    });
  }

  const newVersion = task.deadlineScheduleVersion;

  // Update deadline jobs only when assignment actually changes
  if (assignmentChanged) {
    try {
      await cancelTaskDeadlines(taskId, previousVersion);
      await scheduleTaskDeadlines(task);
    } catch (error) {
      logger.error(
        { err: error, taskId, previousVersion, newVersion },
        "Task assigned successfully, but deadline scheduling failed."
      );
    }
  }

  // Invalidate task-list cache
  try {
    await invalidateTaskListCache();
  } catch (error) {
    logger.error(
      error,
      "Task assignment updated successfully, but cache invalidation failed."
    );
  }

  return task;
};

const transitionTaskStatusService = async (taskId, user, toStatus) => {
  let task = await findTaskById(taskId);
  if (!task) {
    throw new AppError("Task not found.", 404);
  }

  const previousStatus = task.status;
  const previousVersion = task.deadlineScheduleVersion;

  if (user.role !== "admin") {
    if (
      !task.assignedTo ||
      task.assignedTo.toString() !== user.userId.toString()
    ) {
      throw new AppError("Not authorized to transition this task.", 403);
    }
  }

  if (!canTransitionTaskStatus(task.status, user.role, toStatus)) {
    throw new AppError("Invalid task status transition.", 400);
  }

  task = await transitionTaskStatus(taskId, task.status, toStatus);

  if (!task) {
    throw new AppError("Task status changed. Please retry.", 409);
  }

  const newStatus = task.status;
  const assignedTo = task.assignedTo?.toString() ?? null;
  const newVersion = task.deadlineScheduleVersion;

  // Emit status changed event only after successful database update
  if (assignedTo) {
    eventEmitter.emit(TASK_EVENTS.STATUS_CHANGED, {
      eventId: randomUUID(),
      taskId: task._id.toString(),
      assignedTo,
      previousStatus,
      newStatus,
    });
  }

  try {
    await cancelTaskDeadlines(taskId, previousVersion);
    await scheduleTaskDeadlines(task);
  } catch (error) {
    logger.error(
      { err: error, taskId, previousVersion, newVersion },
      "Task status changed successfully, but deadline scheduling failed."
    );
  }

  // Invalidate task-list cache
  try {
    await invalidateTaskListCache();
  } catch (error) {
    logger.error(
      error,
      "Task status changed successfully, but cache invalidation failed."
    );
  }

  return serializeTask(task);
};

const getTasksService = async (userId, role, pagination, filters) => {
  let cacheKey;

  // STEP 1: Try retrieving data from Redis.
  try {
    const version = await getTaskCacheVersion();

    cacheKey = buildTaskListCacheKey({
      version,
      userId,
      role,
      query: {
        ...pagination,
        ...filters,
      },
    });

    const cachedResult = await client.get(cacheKey);

    if (cachedResult) {
      logger.info({ cacheKey }, "Task list cache HIT");

      return JSON.parse(cachedResult);
    }

    logger.info({ cacheKey }, "Task list cache MISS");
  } catch (error) {
    logger.error(error, "Redis cache read failed. Falling back to MongoDB.");
    cacheKey = null;
  }

  // STEP 2: Fetch fresh data from MongoDB.
  let tasks;
  let totalTasks;

  if (role === "admin") {
    tasks = await findAllTasks(pagination, filters);
    totalTasks = await countAllTasks(filters);
  } else {
    tasks = await findTasksCreatedOrAssignedToUser(userId, pagination, filters);
    totalTasks = await countTasksCreatedOrAssignedToUser(userId, filters);
  }

  // STEP 3: Prepare the response.
  const { page, limit } = pagination;

  const totalPages = Math.ceil(totalTasks / limit);

  const serializedTasks = tasks.map((task) => serializeTask(task));

  const result = {
    tasks: serializedTasks,
    pagination: {
      page,
      limit,
      totalTasks,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1 && totalPages > 0,
    },
  };

  // STEP 4: Store the response in Redis.
  if (cacheKey) {
    try {
      await client.set(cacheKey, JSON.stringify(result), {
        EX: 60,
      });

      logger.info({ cacheKey }, "Task list cached successfully");
    } catch (error) {
      logger.error(error, "Redis cache write failed");
    }
  }

  return result;
};

export {
  createTaskService,
  getTaskService,
  updateTaskService,
  deleteTaskService,
  assignTaskService,
  transitionTaskStatusService,
  getTasksService,
};
