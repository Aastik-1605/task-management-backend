import test from "node:test";
import assert from "node:assert/strict";

import {
  getNotificationsQuerySchema,
  notificationIdParamsSchema,
} from "../../src/validations/notification.validation.js";

const validNotificationId = "507f1f77bcf86cd799439011";

test("Notification validation", async (t) => {

  // NOTIFICATION QUERY VALIDATION
  await t.test("Notification query validation", async (t) => {

    await t.test("should apply default pagination values", () => {
      const result = getNotificationsQuerySchema.safeParse({});

      assert.equal(result.success, true);

      assert.deepEqual(result.data, {
        page: 1,
        limit: 10,
      });
    });

    await t.test("should accept valid pagination parameters", () => {
      const result = getNotificationsQuerySchema.safeParse({
        page: "2",
        limit: "20",
      });

      assert.equal(result.success, true);
      assert.equal(result.data.page, 2);
      assert.equal(result.data.limit, 20);
    });

    await t.test("should reject a page number below minimum", () => {
      const result = getNotificationsQuerySchema.safeParse({
        page: "0",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject a limit below minimum", () => {
      const result = getNotificationsQuerySchema.safeParse({
        limit: "0",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject a limit greater than 50", () => {
      const result = getNotificationsQuerySchema.safeParse({
        limit: "51",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject non-numeric pagination values", () => {
      const result = getNotificationsQuerySchema.safeParse({
        page: "abc",
      });

      assert.equal(result.success, false);
    });

  });

  // NOTIFICATION ID VALIDATION
  await t.test("Notification ID validation", async (t) => {

    await t.test("should accept a valid notification ID", () => {
      const result = notificationIdParamsSchema.safeParse({
        notificationId: validNotificationId,
      });

      assert.equal(result.success, true);
    });

    await t.test("should reject an invalid notification ID", () => {
      const result = notificationIdParamsSchema.safeParse({
        notificationId: "invalid-id",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject an ID with fewer than 24 characters", () => {
      const result = notificationIdParamsSchema.safeParse({
        notificationId: "507f1f77bcf86cd7994390",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject a missing notification ID", () => {
      const result = notificationIdParamsSchema.safeParse({});

      assert.equal(result.success, false);
    });

  });

});