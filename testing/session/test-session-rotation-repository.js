import mongoose from "mongoose";
import env from "../../src/config/env.js";

import User from "../../src/models/user.model.js";
import {
  createSession,
  rotateSessionToken,
  findSessionByTokenId,
} from "../../src/repositories/session.repository.js";

import {
  generateRefreshTokenSecret,
  generateTokenFamilyId,
  generateTokenId,
  hashRefreshTokenSecret,
} from "../../src/utils/token.js";

const test = async () => {
  try {
    await mongoose.connect(env.MONGO_URI);

    console.log("Connected to MongoDB");

    // --------------------------------------------------
    // Find a real user
    // --------------------------------------------------

    const user = await User.findOne();

    if (!user) {
      throw new Error("No user found. Create a user first.");
    }

    console.log("Using user:", user._id.toString());

    // --------------------------------------------------
    // Create an initial token/session record
    // --------------------------------------------------

    const oldTokenId = generateTokenId();
    const oldSecret = generateRefreshTokenSecret();
    const tokenFamilyId = generateTokenFamilyId();

    const oldSession = await createSession({
      userId: user._id,
      tokenId: oldTokenId,
      refreshTokenHash: hashRefreshTokenSecret(oldSecret),
      tokenFamilyId,
      expiresAt: new Date(Date.now() + env.SESSION_TTL * 1000),
    });

    console.log("\n--- Initial Session ---");
    console.log("Old Token ID:", oldSession.tokenId);
    console.log("Token Family ID:", oldSession.tokenFamilyId);
    console.log("Revoked At:", oldSession.revokedAt);
    console.log("Replaced By:", oldSession.replacedByTokenId);

    // --------------------------------------------------
    // Generate replacement token ID
    // --------------------------------------------------

    const newTokenId = generateTokenId();

    // --------------------------------------------------
    // First rotation
    // --------------------------------------------------

    console.log("\n--- First Rotation ---");

    const rotatedSession = await rotateSessionToken(
      oldTokenId,
      newTokenId
    );

    if (!rotatedSession) {
      throw new Error("First rotation failed");
    }

    console.log("PASSED");
    console.log("Old Token ID:", rotatedSession.tokenId);
    console.log("Revoked At:", rotatedSession.revokedAt);
    console.log("Replaced By:", rotatedSession.replacedByTokenId);

    // --------------------------------------------------
    // Verify persisted state
    // --------------------------------------------------

    console.log("\n--- Verify Persisted State ---");

    const storedSession =
      await findSessionByTokenId(oldTokenId);

    console.log(
      "Session still exists:",
      Boolean(storedSession)
    );

    console.log(
      "Session revoked:",
      storedSession?.revokedAt !== null
    );

    console.log(
      "Correct replacement token:",
      storedSession?.replacedByTokenId === newTokenId
    );

    // --------------------------------------------------
    // Second rotation attempt
    // --------------------------------------------------

    console.log("\n--- Second Rotation Attempt ---");

    const anotherTokenId = generateTokenId();

    const secondRotation =
      await rotateSessionToken(
        oldTokenId,
        anotherTokenId
      );

    if (secondRotation === null) {
      console.log(
        "PASSED - already revoked token cannot be rotated again"
      );
    } else {
      console.log(
        "FAILED - same token was rotated twice"
      );
    }

    // --------------------------------------------------
    // Final state
    // --------------------------------------------------

    const finalSession =
      await findSessionByTokenId(oldTokenId);

    console.log("\n--- Final State ---");
    console.log("Token ID:", finalSession.tokenId);
    console.log("Revoked At:", finalSession.revokedAt);
    console.log(
      "Replaced By Token ID:",
      finalSession.replacedByTokenId
    );

    console.log("\n=================================");
    console.log("Repository Rotation Test Complete");
    console.log("=================================");

  } catch (error) {
    console.error("\nTEST ERROR:", error);
  } finally {
    await mongoose.disconnect();
    console.log("\nDisconnected from MongoDB");
  }
};

test();