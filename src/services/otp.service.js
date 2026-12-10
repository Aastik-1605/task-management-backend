import { client } from "../config/redis.js";
import logger from "../utils/logger.js";
import AppError from "../utils/AppError.js";
import generateOTP from "../utils/otp.js";
import { hashOTP, compareOTP } from "../utils/password.js";
import env from "../config/env.js";

const getOTPKey = (userId) => `otp:${userId}`;
const getOTPAttemptsKey = (userId) => `otp:attempts:${userId}`;
const getOTPResendCooldownKey = (userId) => `otp:resend:${userId}`;

const createOTPChallenge = async (userId) => {
  const otp = generateOTP();
  await storeOTP(userId, otp);

  return otp;
};

const acquireOTPResendCooldown = async (userId) => {
  const key = getOTPResendCooldownKey(userId);
  const result = await client.set(key, "1", {
    EX: env.OTP_RESEND_COOLDOWN,
    NX: true,
  });

  if(result === null){
    const retryAfter = await client.ttl(key);
    throw new AppError(
      "Please wait before requesting another OTP.",
      429,
      { retryAfter }
    );
  }
};

const releaseOTPResendCooldown = async (userId) => {
  const key = getOTPResendCooldownKey(userId);
  await client.del(key);
};

const storeOTP = async (userId, otp) => {
  try {
    const key = getOTPKey(userId);

    const hashedOTP = await hashOTP(otp);

    await client.set(key, hashedOTP, {
      EX: env.OTP_TTL,
    });

    logger.info({ userId }, "OTP stored successfully");
  } catch (error) {
    logger.error({ err: error, userId }, "Failed to store otp");
    throw error;
  }
};

const verifyOTP = async (userId, enteredOTP) => {
  try {
    const key = getOTPKey(userId);
    const attemptsKey = getOTPAttemptsKey(userId);

    const hashedOTP = await client.get(key);
    
    if (!hashedOTP) {
      throw new AppError(
        "OTP expired or invalid. Please request a new OTP.",
        400
      );
    }

    const isValid = await compareOTP(enteredOTP, hashedOTP);

    if (isValid) {
      await client.del(key);
      await client.del(attemptsKey);

      return true;
    } else {
      const attempts = await client.incr(attemptsKey);

      if (attempts === 1) {
        await client.expire(attemptsKey, env.OTP_TTL);
      }

      if (attempts >= env.OTP_MAX_ATTEMPTS) {
        await client.del(key);
        await client.del(attemptsKey);
      }

      return false;
    }
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    logger.error({ err: error, userId }, "Failed to verify otp");

    throw error;
  }
};

// Exports 
export { 
  createOTPChallenge, 
  storeOTP, 
  verifyOTP, 
  acquireOTPResendCooldown, 
  releaseOTPResendCooldown,
};
