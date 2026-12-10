import express from "express";
import authenticate from "../middlewares/auth.middleware.js";
import authorize from "../middlewares/authorization.middleware.js";
import validateRequest from "../middlewares/validation.middleware.js";
import rateLimiter from "../middlewares/rateLimiter.js";
import {
  createTaskSchema,
  taskIdSchema,
  updateTaskSchema,
  assignTaskSchema,
  transitionTaskSchema,
  listTasksQuerySchema,
} from "../validations/task.validation.js";

import {
  createTaskController,
  getTaskController,
  updateTaskController,
  deleteTaskController,
  assignTaskController,
  transitionTaskStatusController,
  getTasksController,
} from "../controllers/task.controller.js";

const router = express.Router();

// General task endpoints
const taskLimiter = rateLimiter({
  windowSeconds: 60,
  maxRequests: 100,
  keyPrefix: "tasks",
});

router.use(taskLimiter);

/**
 * @swagger
 * /api/tasks:
 *   post:
 *     summary: Create a new task
 *     description: Creates a new unassigned task for the authenticated user.
 *     tags:
 *       - Tasks
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *             properties:
 *               title:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 200
 *                 example: Implement Redis caching
 *                 description: Title of the task.
 *
 *               description:
 *                 type: string
 *                 maxLength: 5000
 *                 default: ""
 *                 example: Cache frequently accessed task queries
 *                 description: Optional task description.
 *
 *               priority:
 *                 type: string
 *                 enum:
 *                   - low
 *                   - medium
 *                   - high
 *                 default: medium
 *                 example: high
 *                 description: Task priority.
 *
 *               dueDate:
 *                 type: string
 *                 format: date-time
 *                 nullable: true
 *                 default: null
 *                 example: "2026-10-20T18:00:00Z"
 *                 description: >
 *                   Optional task deadline. When supplied, the date must be in the 
 *                   future.Set to null to create the task without a deadline.
 *
 *               tags:
 *                 type: array
 *                 maxItems: 10
 *                 uniqueItems: true
 *                 default: []
 *                 items:
 *                   type: string
 *                   maxLength: 30
 *                 example:
 *                   - backend
 *                   - redis
 *                 description: Optional list of unique task tags.
 *
 *     responses:
 *       201:
 *         description: Task created successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Task created successfully
 *                 task:
 *                   $ref: '#/components/schemas/Task'
 *
 *       400:
 *         description: Invalid request data.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ValidationError'
 *
 *       401:
 *         description: Authentication required.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: fail
 *                 message:
 *                   type: string
 *                   example: Authentication required
 *
 *       500:
 *         description: Unexpected server error.
 */
router.post(
  "/",
  authenticate,
  validateRequest(createTaskSchema),
  createTaskController
);

/**
 * @swagger
 * /api/tasks/{taskId}:
 *   get:
 *     summary: Get a task by ID
 *     description: >
 *       Retrieves a single task visible to the authenticated user.
 *       Normal users can view tasks they created or tasks assigned to them.
 *       Admins can view any task.
 *     tags:
 *       - Tasks
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: taskId
 *         required: true
 *         description: MongoDB ObjectId of the task
 *         schema:
 *           type: string
 *           pattern: '^[a-fA-F0-9]{24}$'
 *         example: 6aba7705ab333c11c6115fac
 *
 *     responses:
 *       200:
 *         description: Task retrieved successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 task:
 *                   $ref: '#/components/schemas/Task'
 *
 *       400:
 *         description: Invalid task ID.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ValidationError'
 *
 *       401:
 *         description: Authentication required or access token is invalid.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: fail
 *                 message:
 *                   type: string
 *                   example: Authentication required
 *
 *       404:
 *         description: Task does not exist or is not visible to the authenticated user.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: fail
 *                 message:
 *                   type: string
 *                   example: Task not found
 *
 *       500:
 *         description: Unexpected server error.
 */
router.get(
  "/:taskId",
  authenticate,
  validateRequest(taskIdSchema, "params"),
  getTaskController
);

/**
 * @swagger
 * /api/tasks/{taskId}:
 *   patch:
 *     summary: Update a task
 *     description: >
 *       Updates editable fields of a task.
 *       Admins can update any task. Normal users can update tasks assigned
 *       to them or tasks they created while the task is still unassigned.
 *       Task status, assignment, creator, and system-managed fields cannot
 *       be modified through this endpoint.
 *     tags:
 *       - Tasks
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: path
 *         name: taskId
 *         required: true
 *         description: MongoDB ObjectId of the task
 *         schema:
 *           type: string
 *           pattern: '^[a-fA-F0-9]{24}$'
 *         example: 6aba7705ab333c11c6115fac
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             minProperties: 1
 *             properties:
 *               title:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 200
 *                 example: Implement Redis caching
 *                 description: Updated task title.
 *
 *               description:
 *                 type: string
 *                 maxLength: 5000
 *                 example: Cache frequently accessed task queries
 *                 description: Updated task description. Can be an empty string.
 *
 *               priority:
 *                 type: string
 *                 enum:
 *                   - low
 *                   - medium
 *                   - high
 *                 example: high
 *                 description: Updated task priority.
 *
 *               dueDate:
 *                 type: string
 *                 format: date-time
 *                 nullable: true
 *                 example: "2026-10-20T18:00:00Z"
 *                 description: >
 *                   Updated task deadline. When supplied, the date must be
 *                   in the future. Set to null to remove the deadline.
 *
 *               tags:
 *                 type: array
 *                 maxItems: 10
 *                 uniqueItems: true
 *                 example:
 *                   - backend
 *                   - redis
 *                 description: >
 *                   Updated list of task tags. Each tag can contain a maximum
 *                   of 30 characters.
 *                 items:
 *                   type: string
 *                   maxLength: 30
 *
 *           examples:
 *             updatePriority:
 *               summary: Update priority
 *               value:
 *                 priority: high
 *
 *             updateMultipleFields:
 *               summary: Update multiple fields
 *               value:
 *                 title: Implement Redis caching
 *                 priority: high
 *                 tags:
 *                   - backend
 *                   - redis
 *
 *             clearDueDate:
 *               summary: Remove due date
 *               value:
 *                 dueDate: null
 *
 *     responses:
 *       200:
 *         description: Task updated successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Task updated successfully
 *                 task:
 *                   $ref: '#/components/schemas/Task'
 *
 *       400:
 *         description: >
 *           Invalid task ID, invalid request data, empty update request,
 *           or due date is in the past.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ValidationError'
 *
 *       401:
 *         description: Authentication required or access token is invalid.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: fail
 *                 message:
 *                   type: string
 *                   example: Authentication required
 *
 *       404:
 *         description: >
 *           Task does not exist or the authenticated user does not have
 *           permission to modify it.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: fail
 *                 message:
 *                   type: string
 *                   example: Task not found
 *
 *       500:
 *         description: Unexpected server error.
 */
router.patch(
  "/:taskId",
  authenticate,
  validateRequest(taskIdSchema, "params"),
  validateRequest(updateTaskSchema),
  updateTaskController
);

/**
 * @swagger
 * /api/tasks/{taskId}:
 *   delete:
 *     summary: Delete a task
 *     description: >
 *       Deletes a task permanently.
 *       Admins can delete any task.
 *       Normal users can delete only tasks they created
 *       that are currently unassigned.
 *     tags:
 *       - Tasks
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: taskId
 *         required: true
 *         description: MongoDB ObjectId of the task
 *         schema:
 *           type: string
 *           pattern: '^[a-fA-F0-9]{24}$'
 *         example: 6aba7705ab333c11c6115fac
 *     responses:
 *       204:
 *         description: Task deleted successfully. No response body.
 *       400:
 *         description: Invalid task ID.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ValidationError'
 *       401:
 *         description: Authentication required or access token is invalid.
 *       404:
 *         description: Task does not exist or the user cannot delete it.
 *       500:
 *         description: Unexpected server error.
 */
router.delete(
  "/:taskId",
  authenticate,
  validateRequest(taskIdSchema, "params"),
  deleteTaskController
);

/**
 * @swagger
 * /api/tasks/{taskId}/assignment:
 *   patch:
 *     summary: Assign, reassign, or unassign a task
 *     description: >
 *       Allows an administrator to assign a task to an eligible user,
 *       reassign it to another eligible user, or remove its assignment.
 *       An eligible assignee must have an active account and a verified
 *       email address.
 *     tags: [Tasks]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: taskId
 *         required: true
 *         schema:
 *           type: string
 *           pattern: '^[0-9a-fA-F]{24}$'
 *         description: MongoDB ObjectId of the task
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: false
 *             required:
 *               - assignedTo
 *             properties:
 *               assignedTo:
 *                 type: string
 *                 nullable: true
 *                 pattern: '^[0-9a-fA-F]{24}$'
 *                 description: >
 *                   MongoDB ObjectId of the eligible user to assign.
 *                   Set to null to unassign the task.
 *                 example: "6a8fc8c264d0d80e34266d9f"
 *           examples:
 *             assign:
 *               summary: Assign to an eligible user
 *               value:
 *                 assignedTo: "6a8fc8c264d0d80e34266d9f"
 *             unassign:
 *               summary: Remove the current assignment
 *               value:
 *                 assignedTo: null
 *     responses:
 *       200:
 *         description: Task assignment updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - task
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Task assigned successfully
 *                 task:
 *                   $ref: '#/components/schemas/Task'
 *       400:
 *         description: >
 *           Invalid task ID or request body, missing assignedTo,
 *           unexpected fields, or assignee does not exist or is not eligible.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ValidationError'
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Only administrators can manage task assignments
 *       404:
 *         description: Task not found
 *       500:
 *         description: Internal server error
 */
router.patch(
  "/:taskId/assignment",
  authenticate,
  authorize("admin"),
  validateRequest(taskIdSchema, "params"),
  validateRequest(assignTaskSchema),
  assignTaskController,
);


/**
 * @swagger
 * /api/tasks/{taskId}/transition:
 *   patch:
 *     summary: Transition a task's status
 *     description: >
 *       Changes the status of a task according to the workflow rules.
 *       Normal users can transition only tasks assigned to them and must
 *       follow the permitted status transitions. Administrators can
 *       transition any task and override the normal workflow rules,
 *       including reopening completed tasks.
 *     tags:
 *       - Tasks
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: path
 *         name: taskId
 *         required: true
 *         description: MongoDB ObjectId of the task
 *         schema:
 *           type: string
 *           pattern: '^[0-9a-fA-F]{24}$'
 *         example: 6aba7705ab333c11c6115fab
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: false
 *             required:
 *               - toStatus
 *             properties:
 *               toStatus:
 *                 type: string
 *                 enum:
 *                   - todo
 *                   - in-progress
 *                   - review
 *                   - done
 *                 description: The desired destination status.
 *                 example: in-progress
 *           examples:
 *             startTask:
 *               summary: Start working on a task
 *               value:
 *                 toStatus: in-progress
 *             submitForReview:
 *               summary: Submit a task for review
 *               value:
 *                 toStatus: review
 *             completeTask:
 *               summary: Complete a task
 *               value:
 *                 toStatus: done
 *
 *     responses:
 *       200:
 *         description: Task status updated successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - task
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Task status updated successfully
 *                 task:
 *                   $ref: '#/components/schemas/Task'
 *
 *       400:
 *         description: >
 *           Invalid task ID, invalid request body, or disallowed
 *           status transition.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ValidationError'
 *
 *       401:
 *         description: Authentication required or access token is invalid.
 *
 *       403:
 *         description: >
 *           The authenticated user is not authorized to transition
 *           this task.
 *
 *       404:
 *         description: Task not found.
 *
 *       409:
 *         description: >
 *           The task status changed before the requested transition
 *           could be saved. Retry the request after retrieving the
 *           task's latest state.
 *
 *       500:
 *         description: Unexpected server error.
 */
router.patch(
  "/:taskId/transition",
  authenticate,
  validateRequest(taskIdSchema, "params"),
  validateRequest(transitionTaskSchema),
  transitionTaskStatusController,
);


/**
 * @swagger
 * /api/tasks:
 *   get:
 *     summary: Retrieve tasks
 *     description: >
 *       Retrieves a paginated list of tasks visible to the authenticated user.
 *       Normal users can view tasks they created or tasks assigned to them.
 *       Administrators can view all tasks.
 *       Supports filtering by status and priority, searching across task
 *       titles, descriptions, and tags, and dynamic sorting.
 *     tags:
 *       - Tasks
 *     security:
 *       - bearerAuth: []
 *
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number.
 *
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Number of tasks per page.
 *
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum:
 *             - todo
 *             - in-progress
 *             - review
 *             - done
 *         description: Filter tasks by status.
 *
 *       - in: query
 *         name: priority
 *         schema:
 *           type: string
 *           enum:
 *             - low
 *             - medium
 *             - high
 *         description: Filter tasks by priority.
 *
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *           minLength: 1
 *           maxLength: 100
 *         description: >
 *           Case-insensitive partial search across task titles,
 *           descriptions, and tags.
 *
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum:
 *             - createdAt
 *             - updatedAt
 *             - dueDate
 *             - priority
 *           default: createdAt
 *         description: Field used to sort the results.
 *
 *       - in: query
 *         name: order
 *         schema:
 *           type: string
 *           enum:
 *             - asc
 *             - desc
 *           default: desc
 *         description: Sort direction.
 *
 *     responses:
 *       200:
 *         description: Tasks retrieved successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - message
 *                 - tasks
 *                 - pagination
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Tasks retrieved successfully
 *
 *                 tasks:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Task'
 *
 *                 pagination:
 *                   type: object
 *                   required:
 *                     - page
 *                     - limit
 *                     - totalTasks
 *                     - totalPages
 *                     - hasNextPage
 *                     - hasPrevPage
 *                   properties:
 *                     page:
 *                       type: integer
 *                       example: 1
 *                     limit:
 *                       type: integer
 *                       example: 10
 *                     totalTasks:
 *                       type: integer
 *                       example: 45
 *                     totalPages:
 *                       type: integer
 *                       example: 5
 *                     hasNextPage:
 *                       type: boolean
 *                       example: true
 *                     hasPrevPage:
 *                       type: boolean
 *                       example: false
 *
 *       400:
 *         description: Invalid query parameters.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ValidationError'
 *
 *       401:
 *         description: Authentication required or access token is invalid.
 *
 *       500:
 *         description: Unexpected server error.
 */
router.get(
  "/",
  authenticate,
  validateRequest(listTasksQuerySchema, "query"),
  getTasksController,
);

export default router;
