import logger from "../utils/logger.js";

const errorHandler = (err, req, res, next) => {
  err.statusCode = err.statusCode || 500;
  err.status = err.status || "error";

  // Operational Errors
  if (err.isOperational) {
    return res.status(err.statusCode).json({
      status: err.status,
      message: err.message,
      ...err.details,
    });
  }

  // Programming Errors
  logger.error({
    err,
    path: req.originalUrl,
    method: req.method, 
  },
  "Unexpected application error"
  );

  return res.status(500).json({
    status: "error",
    message: "Something went wrong",
  });
};

export default errorHandler;