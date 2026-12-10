import mongoose from "mongoose";

const NOTIFICATION_TYPES = {
  TASK_ASSIGNED: "TASK_ASSIGNED",
  TASK_STATUS_CHANGED: "TASK_STATUS_CHANGED",
  TASK_DEADLINE_APPROACHING: "TASK_DEADLINE_APPROACHING",
  TASK_OVERDUE: "TASK_OVERDUE",
};

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    eventId: {
      type: String,
      required: true,
      unique: true,
    },
    type: {
      type: String,
      enum: Object.values(NOTIFICATION_TYPES),
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },

    resourceType: {
      type: String,
      enum: ["TASK"],
      required: true,
    },

    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    isRead: {
      type: Boolean,
      default: false,
    },
  }, 
  { timestamps: true, }
);

// ========================================
// DATABASE INDEXES
// ========================================

// 1. User notification history
notificationSchema.index({
  recipient: 1,
  createdAt: -1,
  _id: -1,
});

export { NOTIFICATION_TYPES };

export default mongoose.model("Notification", notificationSchema)