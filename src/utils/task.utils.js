import AppError from "./AppError.js";

const calculateIsOverdue = (task) => {
  return (
    task.dueDate !== null &&
    task.dueDate < new Date() &&
    task.status !== "done"
  );
};

const serializeTask = (task) => {
  const taskObject =
    typeof task.toObject === "function"
      ? task.toObject()
      : task;

  return {
    ...taskObject,
    isOverdue: calculateIsOverdue(task),
  };
};

const validateDueDate = (dueDate) => {
  if (dueDate === undefined || dueDate === null) {
    return;
  }

  const parsedDueDate = new Date(dueDate);

  if (parsedDueDate <= new Date()) {
    throw new AppError(
      "Due date must be in the future.",
      400
    );
  }
};

const escapeRegex = (value) => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

const buildTaskSort = (sortBy, order) => {
  const direction = order === "asc" ? 1 : -1;

  return {
    [sortBy]: direction,
    _id: direction,
  };
};

export {
  calculateIsOverdue,
  serializeTask,
  validateDueDate,
  escapeRegex,
  buildTaskSort,
};