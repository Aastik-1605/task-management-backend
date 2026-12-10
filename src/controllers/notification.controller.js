import { 
  getNotificationsService,
  getUnreadNotificationCountService,
  markNotificationAsReadService,
  markAllNotificationsAsReadService,
 } from "../services/notification.service.js";

 import AppError from "../utils/AppError.js";

const getNotificationsController = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const result = await getNotificationsService(
      userId,
      req.validatedQuery
    );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getUnreadNotificationCountController = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const unreadCount = await getUnreadNotificationCountService(userId);

    return res.status(200).json({
      success: true,
      data: {
        unreadCount,
      },
    });
  } catch (error) {
    next(error);
  }
};

const markNotificationAsReadController = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const { notificationId } = req.params;

    const notification = await markNotificationAsReadService(notificationId, userId);

    if(!notification){
      throw new AppError("Notification not found.", 404);
    }

    return res.status(200).json({
      success: true,
      message: "Notification marked as read successfully.",
      data: notification,
    });
  } catch (error) {
    next(error);
  }
};

const markAllNotificationsAsReadController = async (req, res, next) => {
  try {
    const userId = req.user.userId;

    const result = await markAllNotificationsAsReadService(userId);

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read successfully.",
      data: {
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount,
      },
    });
  } catch (error) {
    next(error);
  }
};

export { 
  getNotificationsController,
  getUnreadNotificationCountController, 
  markNotificationAsReadController,
  markAllNotificationsAsReadController,
};