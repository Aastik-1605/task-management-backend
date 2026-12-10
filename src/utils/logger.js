import env from "../config/env.js";
import pino from 'pino';

const logger = pino({
  level: "info",

  ...(env.NODE_ENV === "development" && {
    transport: {
      target: "pino-pretty",
    },
  }),

  timestamp: pino.stdTimeFunctions.isoTime,
});

export default logger;