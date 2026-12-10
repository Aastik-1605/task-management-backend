import mongoose from "mongoose";
import env from "../../src/config/env.js";

import User from "../../src/models/user.model.js";
import Session from "../../src/models/session.model.js";

import {
  createAuthSession,
  validateRefreshToken,
} from "../../src/services/session.service.js";

import {
  generateRefreshTokenSecret,
} from "../../src/utils/token.js";

const test = async () => {
  try {
    await mongoose.connect(env.MONGO_URI);
    console.log("Connected to MongoDB");

    const user = await User.findOne();

    if (!user) {
      throw new Error("No user found. Create a user first.");
    }

    console.log("Using user:", user._id.toString());

    console.log("\n--- 1. Valid Refresh Token ---");

    const validSessionData = await createAuthSession(user._id);
    const validSession = await validateRefreshToken(
      validSessionData.refreshToken
    );

    console.log("PASSED");
    console.log("Token ID:", validSession.tokenId);

    console.log("\n--- 2. Malformed Refresh Token ---");

    try {
      await validateRefreshToken("invalid-token");
      console.log("FAILED - malformed token was accepted");
    } catch (error) {
      console.log("PASSED - rejected:", error.message);
    }

    console.log("\n--- 3. Unknown Token ID ---");

    const unknownToken =
      "00000000-0000-0000-0000-000000000000." +
      "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    try {
      await validateRefreshToken(unknownToken);
      console.log("FAILED - unknown token ID was accepted");
    } catch (error) {
      console.log("PASSED - rejected:", error.message);
    }

    console.log("\n--- 4. Revoked Session ---");

    const revokedSessionData = await createAuthSession(user._id);

    await Session.findOneAndUpdate(
      { tokenId: revokedSessionData.session.tokenId },
      { revokedAt: new Date() }
    );

    try {
      await validateRefreshToken(revokedSessionData.refreshToken);
      console.log("FAILED - revoked session was accepted");
    } catch (error) {
      console.log("PASSED - rejected:", error.message);
    }

    console.log("\n--- 5. Expired Session ---");

    const expiredSessionData = await createAuthSession(user._id);

    await Session.findOneAndUpdate(
      { tokenId: expiredSessionData.session.tokenId },
      { expiresAt: new Date(Date.now() - 1000) }
    );

    try {
      await validateRefreshToken(expiredSessionData.refreshToken);
      console.log("FAILED - expired session was accepted");
    } catch (error) {
      console.log("PASSED - rejected:", error.message);
    }

    console.log("\n--- 6. Wrong Secret ---");

    const wrongSecretSession = await createAuthSession(user._id);

    const wrongSecretToken =
      `${wrongSecretSession.session.tokenId}.` +
      `${generateRefreshTokenSecret()}`;

    try {
      await validateRefreshToken(wrongSecretToken);
      console.log("FAILED - wrong secret was accepted");
    } catch (error) {
      console.log("PASSED - rejected:", error.message);
    }

    console.log("\n=================================");
    console.log("Refresh Token Validation Tests Complete");
    console.log("=================================");

  } catch (error) {
    console.error("\nTEST ERROR:", error);
  } finally {
    await mongoose.disconnect();
    console.log("\nDisconnected from MongoDB");
  }
};

test();
