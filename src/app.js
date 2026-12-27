import express from "express";
import cors from "cors";
import helmet from "helmet";
import errorHandler from "./middlewares/errorMiddleware.js";
import requestId from "./middlewares/requestId.js";
import requestLogger from "./middlewares/requestLogger.js";
import healthRoutes from "./routes/healthRoutes.js";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth.routes.js";
import taskRoutes from "./routes/task.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import swaggerUi from "swagger-ui-express";
import swaggerSpec from "./config/swagger.js";
import env from "./config/env.js";

const app = express();

const allowedOrigins = env.CORS_ALLOWED_ORIGINS.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const corsOptions = {
  origin: (origin, callback) => {
    // Allow clients that don't send an Origin header.
    // Examples: Postman, curl and server-to-server requests.
    if (!origin) {
      return callback(null, true);
    }

    // Allow explicitly configured browser origins.
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    // Don't grant CORS permission to untrusted origins.
    return callback(null, false);
  },

  credentials: true,

  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
};

app.use(requestId);

app.use(requestLogger);

app.use(cors(corsOptions));

app.use(helmet());

app.use(express.json());

app.use(cookieParser());

app.use("/health", healthRoutes);

app.use("/api/auth", authRoutes);

app.use("/api/tasks", taskRoutes);

app.use("/api/notifications", notificationRoutes);

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use(errorHandler);

export default app;
