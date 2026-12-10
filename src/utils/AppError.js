class AppError extends Error {
  constructor(message, statusCode, details = {}, code = null) {
    super(message);

    this.statusCode = statusCode;
    this.code = code;

    this.status =
      `${statusCode}`.startsWith("4")
        ? "fail"
        : "error";

    this.isOperational = true;
    this.details = details;

    Error.captureStackTrace(this, this.constructor);
  }
}

export default AppError;