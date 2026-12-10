import mongoose from 'mongoose';
import { z } from "zod";

const tagsSchema = z
  .array(z.string().trim().toLowerCase().max(30))
  .refine((tags) => tags.length === new Set(tags).size, {
    message: "Tags must be unique",
  })
  .max(10);

const createTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(200),

    description: z.string().trim().max(5000).default(""),

    priority: z.enum(["low", "medium", "high"]).default("medium"),

    dueDate: z.string().datetime().nullable().default(null),

    tags: tagsSchema.default([]),
  })
  .strict();
  
  const taskIdSchema = z.object({
    taskId: z.string().refine(
      (value) => mongoose.Types.ObjectId.isValid(value),
      {
        message: "Invalid task ID",
      }
    ),
  });


  const updateTaskSchema = z.object({
    title: z.string().trim().min(1).max(200).optional(),

    description: z.string().trim().max(5000).optional(),

    priority: z.enum(["low", "medium", "high"]).optional(),

    dueDate: z.string().datetime().nullable().optional(),

    tags: tagsSchema.optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "At least one field must be provided for update",
    }
  );

  const assignTaskSchema = z.object({
    assignedTo: z.string().nullable().refine(
      (value) =>
        value === null ||
        mongoose.Types.ObjectId.isValid(value),
      {
        message: "Invalid assignee ID",
      }
    ),
  })
  .strict();


  const transitionTaskSchema = z.object({
    toStatus: z.enum(["todo", "in-progress", "review", "done"])
  })
  .strict();

  const listTasksQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    status: z.enum(["todo", "in-progress", "review", "done"]).optional(),
    priority: z.enum(["low", "medium", "high"]).optional(),
    search: z.string().trim().min(1).max(100).optional(),
    sortBy: z.enum([ "createdAt", "updatedAt", "dueDate", "priority", ]).default("createdAt"), 
    order: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();


export { 
  createTaskSchema, 
  taskIdSchema, 
  updateTaskSchema,  
  assignTaskSchema,
  transitionTaskSchema,
  listTasksQuerySchema,
 };




