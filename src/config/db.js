import mongoose from 'mongoose';

import env from './env.js';
import logger from '../utils/logger.js';

const connectDB = async () => {
  try {
    await mongoose.connect(env.MONGO_URI);
    logger.info("MongoDB connected!");
  } catch (error) {
    logger.error(error, "MongoDB connection failed");
    throw error;
  }
};

const closeDB = async () => {
  try {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
      logger.info("MongoDB disconnected!");
    }
  } catch (error) {
    logger.error(error, "MongoDB disconnection failed");
    throw error;
  }
};

export {connectDB, closeDB};