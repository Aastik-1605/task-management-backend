import Task from "../models/task.model.js";
import User from "../models/user.model.js";
import mongoose from "mongoose";
import { Types } from "mongoose";
import { escapeRegex, buildTaskSort, } from "../utils/task.utils.js";

const createTask = async (taskData) => {
  return await Task.create(taskData);
};

const findTaskById = async (taskId) => {
  return await Task.findById(taskId);
};

const findVisibleTaskByUser = async (taskId, userId) => {
  return await Task.findOne({
    _id: taskId, 
    $or: [
      {createdBy: userId},
      {assignedTo: userId},
    ],
  });
};

const updateTaskById = async (taskId, updateData, affectsScheduling) => {
  const updateOperation = {
    $set: updateData,
  };

  if (affectsScheduling) {
    updateOperation.$inc = {
      deadlineScheduleVersion: 1,
    };
  }

  return await Task.findByIdAndUpdate(
    taskId, 
    updateOperation,
    {
      returnDocument: "after",
      runValidators: true,
    },
  );
};

const updateVisibleTaskByUser = async (taskId, userId, updateData, affectsScheduling) => {
  const updateOperation = {
    $set: updateData,
  };

  if (affectsScheduling) {
    updateOperation.$inc = {
      deadlineScheduleVersion: 1,
    };
  }

  return await Task.findOneAndUpdate(
    {
      _id: taskId,
      $or: [
        { assignedTo: userId },
        {
          createdBy: userId,
          assignedTo: null,
        }
      ],
    },
    updateOperation,
    {
      returnDocument: "after",
      runValidators: true,
    },
  );
};

const deleteTaskById = async (taskId) => {
  return await Task.findByIdAndDelete(taskId);
};

const deleteTaskByCreator = async (taskId, userId) => {
  return await Task.findOneAndDelete(
    {
      _id: taskId,
      createdBy: userId,
      assignedTo: null,
    }
  );
};

const findEligibleAssignee = async (userId) => {
  return await User.findOne(
    {
      _id: userId,
      status: "active",
      isEmailVerified: true,
    }
  );
};

const updateTaskAssignment = async (
  taskId,
  assignedTo,
  previousAssigneeId,
  previousVersion
) => {
  const nextAssignee =
    assignedTo === null
      ? null
      : new mongoose.Types.ObjectId(assignedTo);

  const expectedAssignee =
    previousAssigneeId === null
      ? null
      : new mongoose.Types.ObjectId(previousAssigneeId);

  return await Task.findOneAndUpdate(
    {
      _id: taskId,
      assignedTo: expectedAssignee,
      deadlineScheduleVersion: previousVersion,
    },
    [
      {
        $set: {
          assignedTo: nextAssignee,

          deadlineScheduleVersion: {
            $cond: [
              { $eq: ["$assignedTo", nextAssignee] },
              { $ifNull: ["$deadlineScheduleVersion", 0] },
              {
                $add: [
                  { $ifNull: ["$deadlineScheduleVersion", 0] },
                  1,
                ],
              },
            ],
          },
        },
      },
    ],
    {
      returnDocument: "after",
      updatePipeline: true,
    }
  );
};

const transitionTaskStatus = async (taskId, currentStatus, toStatus) => {
  return await Task.findOneAndUpdate(
    {
      _id: taskId,
      status: currentStatus,
    },
    {
      $set: { status: toStatus },
      $inc: {
        deadlineScheduleVersion: 1,
      }
    },
    {
      returnDocument: "after",
      runValidators: true,
    }
  );
};

const findTasksWithPrioritySort = async (query, pagination, order) => {
  const direction = order === "asc" ? 1 : -1;
  const { page, limit } = pagination;
  const skip = (page - 1) * limit;

  return Task.aggregate([
    {
      $match: query,
    },
    {
      $addFields: {
        priorityRank: {
          $switch: {
            branches: [
              { case: { $eq: ["$priority", "low"] }, then: 1 },
              { case: { $eq: ["$priority", "medium"] }, then: 2 },
              { case: { $eq: ["$priority", "high"] }, then: 3 },
            ],
            default: 0,
          },
        },
      },
    },
    {
      $sort: {
        priorityRank: direction,
        _id: direction,
      },
    },
    { $skip: skip },
    { $limit: limit },
    {
      $project: {
        priorityRank: 0,
      },
    },
  ]);
};

const findTasksCreatedOrAssignedToUser = async (userId, pagination, filters) => {

  const { status, priority, search } = filters;
  const userObjectId = new Types.ObjectId(userId);

  const query = {
    $and: [
      {
        $or: [
          { createdBy: userObjectId },
          { assignedTo: userObjectId }
        ]
      }
    ]
  };

  if (status) {
    query.status = status;
  }
  
  if (priority) {
    query.priority = priority;
  }

  if(search){
    const regex = new RegExp(escapeRegex(search), "i");
  
    query.$and.push({
      $or: [
        { title: regex },
        { description: regex },
        { tags: regex }
      ]
    });
  }

  const { page, limit, sortBy, order } = pagination;
  const skip = (page - 1) * limit;

  if (sortBy === "priority") {
    return findTasksWithPrioritySort(
      query,
      pagination,
      order
    );
  }

  return Task.find(query)
  .sort(buildTaskSort(sortBy, order))
  .skip(skip)
  .limit(limit);

};


const findAllTasks = async (pagination, filters) => {
  const query = {};

  const { status, priority, search } = filters;

  if(status){
    query.status = status;
  }

  if(priority){
    query.priority = priority;
  }

  if(search){
    const regex = new RegExp(escapeRegex(search), "i");
  
    query.$or = [
      { title: regex },
      { description: regex },
      { tags: regex },
    ]
  }

  const { page, limit, sortBy, order } = pagination;
  const skip = (page - 1) * limit;

  if (sortBy === "priority") {
    return findTasksWithPrioritySort(
      query,
      pagination,
      order
    );
  }

  return Task.find(query)
    .sort(buildTaskSort(sortBy, order))
    .skip(skip)
    .limit(limit);
};


const countTasksCreatedOrAssignedToUser = async (userId, filters) => {
  const query = {
    $and:[
      {
        $or: [
          { createdBy: userId },
          { assignedTo: userId },
        ]
      },
    ]
  };

  const { status, priority, search } = filters;

  if(status){
    query.status = status;
  }

  if(priority){
    query.priority = priority;
  }

  if(search){
    const regex = new RegExp(escapeRegex(search), "i");

    query.$and.push(
      {
        $or: [
          { title: regex },
          { description: regex },
          { tags: regex }
        ]
      }
    );
  }
  
  return Task.countDocuments(query);
};


const countAllTasks = async (filters) => {
  const query = {};

  const { status, priority, search } = filters;

  if(status){
    query.status = status;
  }

  if(priority){
    query.priority = priority;
  }

  if(search){
    const regex = new RegExp(escapeRegex(search), "i");

    query.$or = [
      { title: regex },
      { description: regex },
      { tags: regex },
    ]
  }

  return Task.countDocuments(query);
};


export {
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
  findTasksWithPrioritySort,
  findTasksCreatedOrAssignedToUser,
  findAllTasks,
  countTasksCreatedOrAssignedToUser,
  countAllTasks,
};

