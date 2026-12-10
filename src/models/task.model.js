import mongoose from "mongoose";

const taskSchema = new mongoose.Schema(
  {
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 200,
    },

    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 5000,
    },

    status: {
      type: String,
      enum: ["todo", "in-progress", "review", "done"],
      default: "todo",
    },

    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },

    dueDate: {
      type: Date,
      default: null,
    },

    tags: [
      {
        type: String,
        trim: true,
        lowercase: true,
        maxlength: 30,
      },
    ],

    deadlineScheduleVersion: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// ========================================
// DATABASE INDEXES
// ========================================

// 1. Default admin task listing
taskSchema.index({
  createdAt: -1,
  _id: -1,
});

// 2. Tasks created by a particular user
taskSchema.index({
  createdBy: 1,
  createdAt: -1,
  _id: -1,
});

// 3. Tasks assigned to a particular user
taskSchema.index({
  assignedTo: 1,
  createdAt: -1,
  _id: -1,
});

// 4. Updated date sorting
taskSchema.index({
  updatedAt: -1,
  _id: -1,
});

// 5. Due date sorting
taskSchema.index({
  dueDate: 1,
  _id: 1,
});

// 6. Admin status filtering, sorting and counting
taskSchema.index({
  status: 1,
  createdAt: -1,
  _id: -1,
});

export default mongoose.model("Task", taskSchema);