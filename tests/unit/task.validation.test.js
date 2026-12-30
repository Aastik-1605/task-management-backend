import test from "node:test";
import assert from "node:assert/strict";

import {
  createTaskSchema,
  updateTaskSchema,
  taskIdSchema,
  assignTaskSchema,
  transitionTaskSchema,
  listTasksQuerySchema,
} from "../../src/validations/task.validation.js";

const validTaskId = "507f1f77bcf86cd799439011";

test("Task validation", async (t) => {

  // CREATE TASK SCHEMA
  await t.test("Create task validation", async (t) => {

    await t.test("should accept a valid title", () => {
      const result = createTaskSchema.safeParse({
        title: "Redis caching",
      });

      assert.equal(result.success, true);
    });

    await t.test("should reject an invalid priority", () => {
      const result = createTaskSchema.safeParse({
        title: "Redis caching",
        priority: "urgent",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject protected status field", () => {
      const result = createTaskSchema.safeParse({
        title: "Redis caching",
        status: "done",
      });

      assert.equal(result.success, false);
    });

    await t.test("should accept empty tags", () => {
      const result = createTaskSchema.safeParse({
        title: "Redis caching",
        tags: [],
      });

      assert.equal(result.success, true);
      assert.deepEqual(result.data.tags, []);
    });

    await t.test("should reject duplicate tags", () => {
      const result = createTaskSchema.safeParse({
        title: "Redis caching",
        tags: ["Redis", "redis"],
      });

      assert.equal(result.success, false);
    });

    await t.test("should trim whitespace and convert tags to lowercase", () => {
      const result = createTaskSchema.safeParse({
        title: "Redis caching",
        tags: [" Redis ", "Backend"],
      });

      assert.equal(result.success, true);
      assert.deepEqual(result.data.tags, ["redis", "backend"]);
    });

    await t.test("should reject unknown fields", () => {
      const result = createTaskSchema.safeParse({
        title: "Redis caching",
        foo: "bar",
      });

      assert.equal(result.success, false);
    });

  });

  // UPDATE TASK SCHEMA
  await t.test("Update task validation", async (t) => {

    await t.test("should accept a valid partial update", () => {
      const result = updateTaskSchema.safeParse({
        title: "Updated task title",
      });

      assert.equal(result.success, true);
    });

    await t.test("should accept multiple valid update fields", () => {
      const result = updateTaskSchema.safeParse({
        title: "Updated task",
        description: "Updated description",
        priority: "high",
      });

      assert.equal(result.success, true);
    });

    await t.test("should reject an empty update object", () => {
      const result = updateTaskSchema.safeParse({});

      assert.equal(result.success, false);
    });

    await t.test("should reject an invalid priority", () => {
      const result = updateTaskSchema.safeParse({
        priority: "urgent",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject unknown fields", () => {
      const result = updateTaskSchema.safeParse({
        title: "Updated task",
        status: "done",
      });

      assert.equal(result.success, false);
    });

  });

  // TASK ID SCHEMA
  await t.test("Task ID validation", async (t) => {

    await t.test("should accept a valid MongoDB ObjectId", () => {
      const result = taskIdSchema.safeParse({
        taskId: validTaskId,
      });

      assert.equal(result.success, true);
    });

    await t.test("should reject an invalid MongoDB ObjectId", () => {
      const result = taskIdSchema.safeParse({
        taskId: "invalid-id",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject a missing task ID", () => {
      const result = taskIdSchema.safeParse({});

      assert.equal(result.success, false);
    });

  });

  // ASSIGN TASK SCHEMA
  await t.test("Task assignment validation", async (t) => {

    await t.test("should accept a valid assignee ID", () => {
      const result = assignTaskSchema.safeParse({
        assignedTo: validTaskId,
      });

      assert.equal(result.success, true);
    });

    await t.test("should accept null for unassignment", () => {
      const result = assignTaskSchema.safeParse({
        assignedTo: null,
      });

      assert.equal(result.success, true);
    });

    await t.test("should reject an invalid assignee ID", () => {
      const result = assignTaskSchema.safeParse({
        assignedTo: "invalid-user-id",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject a missing assignedTo field", () => {
      const result = assignTaskSchema.safeParse({});

      assert.equal(result.success, false);
    });

  });

  // TRANSITION TASK SCHEMA
  await t.test("Task status transition validation", async (t) => {

    await t.test("should accept a valid target status", () => {
      const result = transitionTaskSchema.safeParse({
        toStatus: "in-progress",
      });

      assert.equal(result.success, true);
    });

    await t.test("should reject an invalid target status", () => {
      const result = transitionTaskSchema.safeParse({
        toStatus: "completed",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject a missing target status", () => {
      const result = transitionTaskSchema.safeParse({});

      assert.equal(result.success, false);
    });

    await t.test("should reject unknown fields", () => {
      const result = transitionTaskSchema.safeParse({
        toStatus: "done",
        status: "todo",
      });

      assert.equal(result.success, false);
    });

  });

  // LIST TASKS QUERY SCHEMA
  await t.test("Task listing query validation", async (t) => {

    await t.test("should apply default query values", () => {
      const result = listTasksQuerySchema.safeParse({});

      assert.equal(result.success, true);

      assert.deepEqual(result.data, {
        page: 1,
        limit: 10,
        sortBy: "createdAt",
        order: "desc",
      });
    });

    await t.test("should accept valid pagination parameters", () => {
      const result = listTasksQuerySchema.safeParse({
        page: "2",
        limit: "20",
      });

      assert.equal(result.success, true);
      assert.equal(result.data.page, 2);
      assert.equal(result.data.limit, 20);
    });

    await t.test("should reject a page number below the minimum", () => {
      const result = listTasksQuerySchema.safeParse({
        page: "0",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject a limit greater than 100", () => {
      const result = listTasksQuerySchema.safeParse({
        limit: "101",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject an invalid status filter", () => {
      const result = listTasksQuerySchema.safeParse({
        status: "completed",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject an invalid priority filter", () => {
      const result = listTasksQuerySchema.safeParse({
        priority: "urgent",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject an invalid sort field", () => {
      const result = listTasksQuerySchema.safeParse({
        sortBy: "title",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject an invalid sort order", () => {
      const result = listTasksQuerySchema.safeParse({
        order: "random",
      });

      assert.equal(result.success, false);
    });

    await t.test("should reject unknown query parameters", () => {
      const result = listTasksQuerySchema.safeParse({
        page: "1",
        unknown: "value",
      });

      assert.equal(result.success, false);
    });

  });

});