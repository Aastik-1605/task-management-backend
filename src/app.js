import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import errorHandler from './middlewares/errorMiddleware.js';
import requestId from './middlewares/requestId.js';
import requestLogger from './middlewares/requestLogger.js';
import healthRoutes from "./routes/healthRoutes.js";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth.routes.js";
import taskRoutes from "./routes/task.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import swaggerUi from "swagger-ui-express";
import swaggerSpec from "./config/swagger.js";

const app = express();

app.use(requestId);

app.use(requestLogger);

app.use(express.json());

app.use(cookieParser());

app.use(cors());

app.use(helmet());

app.use("/health", healthRoutes);

app.use("/api/auth", authRoutes);

app.use("/api/tasks", taskRoutes);

app.use("/api/notifications", notificationRoutes);

app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec)
);

app.use(errorHandler);

export default app;