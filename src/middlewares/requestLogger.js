import logger from '../utils/logger.js';

const requestLogger = (req, res, next) => {
  const start = Date.now();

  res.on("finish", () => {
    const duration = Date.now() - start;

    const logData = {
      requestId: req.requestId,
      ip: req.ip,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      duration,
    };

    const { statusCode } = res;

    if(statusCode >= 400 && statusCode < 500){
      logger.warn(logData, "Request Completed");
    } else if (statusCode >= 500){
      logger.error(logData, "Request Completed");
    } else{
      logger.info(logData, "Request Completed");
    }

  });

  next();
};

export default requestLogger;