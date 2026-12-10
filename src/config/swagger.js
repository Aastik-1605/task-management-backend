import swaggerJsdoc from "swagger-jsdoc";

const options = {
  definition: {
    openapi: "3.0.0",

    info: {
      title: "Task Management API",
      version: "1.0.0",
      description: "Production-grade Task Management Backend API",
    },

    servers: [
      {
        url: "http://localhost:5000",
      },
    ],

    tags: [
      { name: "Health" },
      { name: "Auth" },
      { name: "Tasks" },
      { name: "Notifications" },
    ],

    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },

      schemas: {
        // Public user representation
        PublicUser: {
          type: "object",
          required: ["_id", "name", "email", "role"],
          properties: {
            _id: {
              type: "string",
              example: "68d123456789abcdef123456",
            },
            name: {
              type: "string",
              example: "John Doe",
            },
            email: {
              type: "string",
              format: "email",
              example: "john@example.com",
            },
            role: {
              type: "string",
              enum: ["user", "admin", "manager"],
              example: "user",
            },
          },
        },

        // Task representation
        Task: {
          type: "object",
          required: [
            "_id",
            "createdBy",
            "title",
            "status",
            "priority",
            "createdAt",
            "updatedAt",
          ],
          properties: {
            _id: {
              type: "string",
              example: "68d123456789abcdef123456",
            },

            createdBy: {
              type: "string",
              example: "68d123456789abcdef123456",
            },

            assignedTo: {
              type: "string",
              nullable: true,
              example: null,
            },

            title: {
              type: "string",
              example: "Implement Redis caching",
            },

            description: {
              type: "string",
              example: "Cache frequently accessed task queries",
            },

            status: {
              type: "string",
              enum: ["todo", "in-progress", "review", "done"],
              example: "todo",
            },

            priority: {
              type: "string",
              enum: ["low", "medium", "high"],
              example: "high",
            },

            dueDate: {
              type: "string",
              format: "date-time",
              nullable: true,
              example: "2026-10-01T18:00:00Z",
            },

            tags: {
              type: "array",
              items: {
                type: "string",
              },
              example: ["backend", "redis"],
            },

            isOverdue: {
              type: "boolean",
              example: false,
            },

            createdAt: {
              type: "string",
              format: "date-time",
            },

            updatedAt: {
              type: "string",
              format: "date-time",
            },
          },
        },

        // Notification representation
        Notification: {
          type: "object",
          required: [
            "_id",
            "recipient",
            "eventId",
            "type",
            "title",
            "message",
            "resourceType",
            "resourceId",
            "isRead",
            "createdAt",
            "updatedAt",
          ],
          properties: {
            _id: {
              type: "string",
              example: "68d123456789abcdef123456",
            },

            recipient: {
              type: "string",
              example: "68d123456789abcdef123456",
            },

            eventId: {
              type: "string",
              example: "a7f1c8d2-1234-4567-8901-abcdef123456",
            },

            type: {
              type: "string",
              enum: [
                "TASK_ASSIGNED",
                "TASK_STATUS_CHANGED",
                "TASK_DEADLINE_APPROACHING",
                "TASK_OVERDUE",
              ],
              example: "TASK_ASSIGNED",
            },

            title: {
              type: "string",
              example: "New task assigned",
            },

            message: {
              type: "string",
              example: "You have been assigned a new task.",
            },

            resourceType: {
              type: "string",
              enum: ["TASK"],
              example: "TASK",
            },

            resourceId: {
              type: "string",
              example: "68d123456789abcdef123456",
            },

            isRead: {
              type: "boolean",
              example: false,
            },

            createdAt: {
              type: "string",
              format: "date-time",
            },

            updatedAt: {
              type: "string",
              format: "date-time",
            },
          },
        },

        // Validation failure response
        ValidationError: {
          type: "object",
          required: ["status", "message"],
          properties: {
            status: {
              type: "string",
              enum: ["fail"],
              example: "fail",
            },

            message: {
              type: "string",
              example: "Invalid request data",
            },

            errors: {
              type: "array",
              items: {
                type: "object",
                required: ["field", "message"],
                properties: {
                  field: {
                    type: "string",
                    example: "priority",
                  },

                  message: {
                    type: "string",
                    example:
                      'Invalid option: expected one of "low"|"medium"|"high"',
                  },
                },
              },
            },
          },
        },

        // Authentication failure response
        UnauthorizedError: {
          type: "object",
          required: ["status", "message"],
          properties: {
            status: {
              type: "string",
              example: "fail",
            },
            message: {
              type: "string",
              example: "You are not authenticated.",
            },
          },
        },

        // Resource not found response
        NotFoundError: {
          type: "object",
          required: ["status", "message"],
          properties: {
            status: {
              type: "string",
              example: "fail",
            },
            message: {
              type: "string",
              example: "Notification not found.",
            },
          },
        },

        // Unexpected application error response
        InternalServerError: {
          type: "object",
          required: ["status", "message"],
          properties: {
            status: {
              type: "string",
              example: "error",
            },
            message: {
              type: "string",
              example: "Something went wrong",
            },
          },
        },
      },
    },
  },

  apis: ["./src/routes/*.js"],
};

const swaggerSpec = swaggerJsdoc(options);

export default swaggerSpec;