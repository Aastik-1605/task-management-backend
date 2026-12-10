import mongoose from "mongoose";
import env from "../../src/config/env.js";
import { client } from "../../src/config/redis.js";

import User from "../../src/models/user.model.js";
import {
  createOTPChallenge,
  verifyOTP,
  acquireOTPResendCooldown,
} from "../../src/services/otp.service.js";

const test = async () => {
  let user;

  try {
    await mongoose.connect(env.MONGO_URI);
    await client.connect();

    console.log("Connected to MongoDB and Redis");

    user = await User.findOne();

    if (!user) {
      throw new Error("No user found. Create a user first.");
    }

    const userId = user._id.toString();

    console.log("\n--- OTP Creation / TTL ---");
    const otp = await createOTPChallenge(userId);
    console.log("OTP generated:", otp);

    const ttl = await client.ttl(`otp:${userId}`);
    console.log("OTP TTL:", ttl);

    console.log("\n--- Correct OTP ---");
    console.log("Result:", await verifyOTP(userId, otp));

    console.log("\n--- OTP Replay ---");

    try {
      await verifyOTP(userId, otp);
      console.log("Replay protection: FAILED - OTP was accepted");
    } catch (error) {
      console.log("Replay protection: PASSED - OTP rejected:", error.message);
    }

    console.log("\n--- Wrong OTP Attempts ---");
    const secondOtp = await createOTPChallenge(userId);

    for (let attempt = 1; attempt <= env.OTP_MAX_ATTEMPTS; attempt++) {
      const result = await verifyOTP(userId, "000000");
      console.log(`Attempt ${attempt}:`, result);
    }

    console.log(
      "OTP exists after max attempts:",
      Boolean(await client.get(`otp:${userId}`))
    );

    console.log("\n--- Resend Cooldown ---");
    const cooldownKey = `otp:resend:${userId}`;
    await client.del(cooldownKey);

    try {
      await acquireOTPResendCooldown(userId);
      console.log("First request: PASSED");
    } catch (error) {
      console.log("First request: FAILED", error.message);
    }

    try {
      await acquireOTPResendCooldown(userId);
      console.log("Second request: FAILED - cooldown was bypassed");
    } catch (error) {
      console.log("Second request: PASSED - rejected:", error.message);
      console.log("Retry after:", error.details?.retryAfter);
    }

  } catch (error) {
    console.error("\nTEST ERROR:", error);
  } finally {
    try {
      if (client.isOpen) {
        await client.quit();
      }
    } catch {}

    await mongoose.disconnect();
    console.log("\nDisconnected from MongoDB");
  }
};

test();
