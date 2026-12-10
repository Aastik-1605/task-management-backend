import { z } from "zod";

const getNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(10),
});

const notificationIdParamsSchema = z.object({
  notificationId: z.string().regex(
    /^[0-9a-fA-F]{24}$/,
    "Invalid notification ID"
  ),
});

export {
  getNotificationsQuerySchema,
  notificationIdParamsSchema,
};