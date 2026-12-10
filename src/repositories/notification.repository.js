import Notification from "../models/notification.model.js";

// 1. Create notification
const createNotification = async (notificationData) => {
  return await Notification.create(notificationData);
};

// 2. Retrieve notifications with pagination
const findNotificationsByRecipient = async (
  recipientId,
  { page, limit }
) => {
  const skip = (page - 1) * limit;
  return await Notification.find({ recipient: recipientId })
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(limit)
    .lean();
};

// 3. Count unread notifications
const countUnreadNotifications = async (recipientId) => {
  return await Notification.countDocuments({
    recipient: recipientId,
    isRead: false,
  });
};

// 4. Count notification by recipient
const countNotificationsByRecipient = async (recipientId) => {
  return await Notification.countDocuments({
    recipient: recipientId,
  });
};

// 5. Mark one notification as read
const markNotificationAsRead = async (
  notificationId, 
  recipientId,
) => {
  return await Notification.findOneAndUpdate(
    {
      _id: notificationId,
      recipient: recipientId,
    },
    {
      $set: { isRead: true },
    },
    {
      returnDocument: "after",
    }
  ).lean();
};

// 6. Mark all notifications as read
const markAllNotificationsAsRead = async (recipientId) => {
  return await Notification.updateMany(
    {
      recipient: recipientId,
      isRead: false,
    },
    {
      $set: { isRead: true },
    },
  );
};

export {
  createNotification,
  findNotificationsByRecipient,
  countUnreadNotifications,
  countNotificationsByRecipient,
  markNotificationAsRead,
  markAllNotificationsAsRead,
};