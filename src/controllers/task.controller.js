import {
  createTaskService,
  getTaskService,
  updateTaskService,
  deleteTaskService,
  assignTaskService,
  transitionTaskStatusService,
  getTasksService,
} from "../services/task.service.js";

const createTaskController = async (req, res) => {
  const task = await createTaskService(
    req.body,
    req.user.userId
  );

  return res.status(201).json({
    message: "Task created successfully",
    task,
  });
};


const getTaskController = async (req, res) => {
  const task = await getTaskService(
    req.params.taskId,
    req.user.userId,
    req.user.role,
  );

  if (!task) {
    return res.status(404).json({
      status: "fail",
      message: "Task not found",
    });
  }

  return res.status(200).json({
    task,
  });
};


const updateTaskController = async (req, res) => {
  const task = await updateTaskService(
    req.params.taskId,
    req.user.userId,
    req.user.role,
    req.body,
  );

  if (!task) {
    return res.status(404).json({
      status: "fail",
      message: "Task not found",
    });
  }

  return res.status(200).json({
    message: "Task updated successfully",
    task,
  });
};

const deleteTaskController = async (req, res) => {
  const deleted = await deleteTaskService(
    req.params.taskId,
    req.user.userId,
    req.user.role,
  );

  if(!deleted){
    return res.status(404).json({
      status: "fail",
      message: "Task not found",
    });
  }

  return res.status(204).send();
};

const assignTaskController = async (req, res) => {
  const task = await assignTaskService(
    req.params.taskId,
    req.body.assignedTo,
  )

  return res.status(200).json({
    message: "Task assigned successfully",
    task,
  });
};


const transitionTaskStatusController = async (req, res) => {
  const task = await transitionTaskStatusService(
    req.params.taskId,
    req.user,
    req.body.toStatus,
  );

  return res.status(200).json({
    message: "Task status updated successfully",
    task,
  });
};

const getTasksController = async (req, res) => {
  const { page, limit, status, priority, search, sortBy, order } = req.validatedQuery;

  const result = await getTasksService(
    req.user.userId,
    req.user.role,
    {page, limit, sortBy, order},
    {status, priority, search},
  )

  return res.status(200).json({
    message: "Tasks retrieved successfully",
    tasks: result.tasks,
    pagination: result.pagination,
  });
};

export {
  createTaskController,
  getTaskController,
  updateTaskController,
  deleteTaskController,
  assignTaskController,
  transitionTaskStatusController,
  getTasksController,
};