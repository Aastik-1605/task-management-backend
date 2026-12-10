import mongoose from "mongoose";
import env from "../../src/config/env.js";
import User from "../../src/models/user.model.js";
import Session from "../../src/models/session.model.js";

import {
  createAuthSession,
  rotateRefreshToken,
} from "../../src/services/session.service.js";

import { parseRefreshToken } from "../../src/utils/token.js";

const runTest = async () => {
  try {
    await mongoose.connect(env.MONGO_URI);
    console.log("Connected to MongoDB");

    // --------------------------------------------------
    // 1. Find a real user
    // --------------------------------------------------

    const user = await User.findOne();

    if (!user) {
      throw new Error("No user found. Create a user first.");
    }

    console.log("Using user:", user._id.toString());

    // --------------------------------------------------
    // 2. Create initial session (Token A)
    // --------------------------------------------------

    const {
      refreshToken: refreshTokenA,
      session: sessionA,
    } = await createAuthSession(user._id);

    console.log("\n--- Initial Session (A) ---");
    console.log("Token A:", refreshTokenA);
    console.log("Token ID A:", sessionA.tokenId);
    console.log("Family ID:", sessionA.tokenFamilyId);
    console.log("Expires At:", sessionA.expiresAt);

    // --------------------------------------------------
    // 3. Rotate A → B
    // --------------------------------------------------

    const resultB = await rotateRefreshToken(refreshTokenA);

    const refreshTokenB = resultB.refreshToken;
    const sessionB = resultB.session;

    const parsedB = parseRefreshToken(refreshTokenB);

    console.log("\n--- Rotation A → B ---");
    console.log("New Token B:", refreshTokenB);
    console.log("Token ID B:", sessionB.tokenId);

    console.log(
      "Different Token ID:",
      sessionA.tokenId !== sessionB.tokenId
    );

    console.log(
      "Same Family:",
      sessionA.tokenFamilyId === sessionB.tokenFamilyId
    );

    console.log(
      "Same Expiry:",
      sessionA.expiresAt.getTime() === sessionB.expiresAt.getTime()
    );

    // --------------------------------------------------
    // 4. Verify A was revoked and linked to B
    // --------------------------------------------------

    const storedA = await Session.findOne({
      tokenId: sessionA.tokenId,
    });

    console.log("\n--- Verify Token A ---");

    console.log(
      "A still exists:",
      Boolean(storedA)
    );

    console.log(
      "A revoked:",
      storedA.revokedAt !== null
    );

    console.log(
      "A points to B:",
      storedA.replacedByTokenId === sessionB.tokenId
    );

    // --------------------------------------------------
    // 5. Verify B exists and is active
    // --------------------------------------------------

    const storedB = await Session.findOne({
      tokenId: sessionB.tokenId,
    });

    console.log("\n--- Verify Token B ---");

    console.log(
      "B exists:",
      Boolean(storedB)
    );

    console.log(
      "B active:",
      storedB.revokedAt === null
    );

    console.log(
      "B belongs to same family:",
      storedB.tokenFamilyId === storedA.tokenFamilyId
    );

    // --------------------------------------------------
    // 6. Old Token A must no longer work
    // --------------------------------------------------

    console.log("\n--- Reuse Token A ---");

    try {
      await rotateRefreshToken(refreshTokenA);

      console.log("FAILED - revoked token was accepted");
    } catch (error) {
      console.log("PASSED - revoked token rejected");
      console.log("Error:", error.message);
    }

    // --------------------------------------------------
    // 7. Rotate B → C
    // --------------------------------------------------

    const resultC = await rotateRefreshToken(refreshTokenB);

    const sessionC = resultC.session;

    console.log("\n--- Rotation B → C ---");

    console.log(
      "B → C successful:",
      Boolean(sessionC)
    );

    console.log(
      "B and C have different IDs:",
      sessionB.tokenId !== sessionC.tokenId
    );

    console.log(
      "Same Family:",
      sessionB.tokenFamilyId === sessionC.tokenFamilyId
    );

    console.log(
      "Same Absolute Expiry:",
      sessionB.expiresAt.getTime() === sessionC.expiresAt.getTime()
    );

    // --------------------------------------------------
    // 8. Final chain verification
    // --------------------------------------------------

    const finalA = await Session.findOne({
      tokenId: sessionA.tokenId,
    });

    const finalB = await Session.findOne({
      tokenId: sessionB.tokenId,
    });

    const finalC = await Session.findOne({
      tokenId: sessionC.tokenId,
    });

    console.log("\n--- Final Token Chain ---");

    console.log(
      "A → B:",
      finalA.replacedByTokenId === finalB.tokenId
    );

    console.log(
      "B → C:",
      finalB.replacedByTokenId === finalC.tokenId
    );

    console.log(
      "A revoked:",
      finalA.revokedAt !== null
    );

    console.log(
      "B revoked:",
      finalB.revokedAt !== null
    );

    console.log(
      "C active:",
      finalC.revokedAt === null
    );

    console.log(
      "Same family across A/B/C:",
      finalA.tokenFamilyId === finalB.tokenFamilyId &&
      finalB.tokenFamilyId === finalC.tokenFamilyId
    );

    console.log(
      "Same expiry across A/B/C:",
      finalA.expiresAt.getTime() === finalB.expiresAt.getTime() &&
      finalB.expiresAt.getTime() === finalC.expiresAt.getTime()
    );

    console.log("\n=================================");
    console.log("Session Rotation Test Complete");
    console.log("=================================");

  } catch (error) {
    console.error("\nTEST FAILED");
    console.error(error);

  } finally {
    await mongoose.disconnect();
    console.log("\nDisconnected from MongoDB");
  }
};

runTest();