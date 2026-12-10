import express from "express";
import authenticate from "../middlewares/auth.middleware.js";
import validateRequest from "../middlewares/validation.middleware.js";
import rateLimiter from "../middlewares/rateLimiter.js";

import { getNotificationsQuerySchema, notificationIdParamsSchema } from "../validations/notification.validation.js";

import {
  getNotificationsController,
  getUnreadNotificationCountController,
  markNotificationAsReadController,
  markAllNotificationsAsReadController,
} from "../controllers/notification.controller.js";

const router = express.Router();

// General notification API rate limiter
const notificationLimiter = rateLimiter({
  windowSeconds: 60,
  maxRequests: 100,
  keyPrefix: "notifications",
});

router.use(notificationLimiter);


// Retrieve notification history
/**
 * @swagger
 * /api/notifications:
 *   get:
 *     summary: Retrieve notification history
 *     description: Retrieves the authenticated user's paginated notification history.
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *         description: Number of notifications per page
 *     responses:
 *       200:
 *         description: Notifications retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     notifications:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Notification'
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         page:
 *                           type: integer
 *                         limit:
 *                           type: integer
 *                         totalNotifications:
 *                           type: integer
 *                         totalPages:
 *                           type: integer
 *                         hasNextPage:
 *                           type: boolean
 *                         hasPrevPage:
 *                           type: boolean
 *       400:
 *         description: Invalid pagination parameters
 *       401:
 *         description: Authentication required
 *       429:
 *         description: Too many requests
 *       500:
 *         description: Internal server error
 */
router.get(
  "/",
  authenticate,
  validateRequest(getNotificationsQuerySchema, "query"),
  getNotificationsController
);


// Retrieve unread notification count
/**
 * @swagger
 * /api/notifications/unread-count:
 *   get:
 *     summary: Retrieve unread notification count
 *     description: Returns the number of unread notifications belonging to the authenticated user.
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Unread notification count retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     unreadCount:
 *                       type: integer
 *                       example: 5
 *       401:
 *         description: Authentication required
 *       429:
 *         description: Too many requests
 *       500:
 *         description: Internal server error
 */
router.get(
  "/unread-count",
  authenticate,
  getUnreadNotificationCountController
);


// Mark all notifications as read
/**
 * @swagger
 * /api/notifications/read-all:
 *   patch:
 *     summary: Mark all notifications as read
 *     description: Marks all unread notifications belonging to the authenticated user as read.
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All notifications marked as read successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: All notifications marked as read successfully.
 *                 data:
 *                   type: object
 *                   properties:
 *                     matchedCount:
 *                       type: integer
 *                       example: 5
 *                     modifiedCount:
 *                       type: integer
 *                       example: 5
 *       401:
 *         description: Authentication required
 *       429:
 *         description: Too many requests
 *       500:
 *         description: Internal server error
 */
router.patch(
  "/read-all",
  authenticate,
  markAllNotificationsAsReadController
);


// Mark an individual notification as read
/**
 * @swagger
 * /api/notifications/{notificationId}/read:
 *   patch:
 *     summary: Mark an individual notification as read
 *     description: Marks a specific notification as read if it belongs to the authenticated user.
 *     tags: [Notifications]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: notificationId
 *         required: true
 *         schema:
 *           type: string
 *           pattern: '^[0-9a-fA-F]{24}$'
 *         description: MongoDB notification ObjectId
 *     responses:
 *       200:
 *         description: Notification marked as read successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Notification marked as read successfully.
 *                 data:
 *                   $ref: '#/components/schemas/Notification'
 *       400:
 *         description: Invalid notification ID
 *       401:
 *         description: Authentication required
 *       404:
 *         description: Notification not found
 *       429:
 *         description: Too many requests
 *       500:
 *         description: Internal server error
 */
router.patch(
  "/:notificationId/read",
  authenticate,
  validateRequest(notificationIdParamsSchema, "params"),
  markNotificationAsReadController
);

export default router;