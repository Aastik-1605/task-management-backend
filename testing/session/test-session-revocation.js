import mongoose from "mongoose";

import { connectDB, closeDB } from "../../src/config/db.js";

import {
  createAuthSession,
  revokeAuthSessionFamily,
} from "../../src/services/session.service.js";

import {
  findSessionByTokenId,
  findSessionFamilyById,
} from "../../src/repositories/session.repository.js";

const testSessionRevocation = async () => {
  console.log("\nStarting session revocation test...");

  // Replace with an existing test user's MongoDB ObjectId.
  const userId = new mongoose.Types.ObjectId(
    "6a8fce2be1680cac3badfbd0"
  );

  await connectDB();

  try {
    // 1. Create a session and its family.
    const { session } = await createAuthSession(userId);

    console.log("\nInitial session created.");

    const tokenFamilyId = session.tokenFamilyId;

    // 2. Revoke the entire session family.
    await revokeAuthSessionFamily(tokenFamilyId);

    console.log("\nSession-family revocation completed.");

    // 3. Verify MongoDB session state.
    const updatedSession = await findSessionByTokenId(
      session.tokenId
    );

    const updatedFamily = await findSessionFamilyById(
      tokenFamilyId
    );

    console.log("\nMongoDB verification:");

    console.table({
      sessionRevoked: updatedSession.revokedAt !== null,
      familyRevoked: updatedFamily.revokedAt !== null,
      familyVersion: updatedFamily.version,
    });

    // 4. Assertions.
    if (
      updatedSession.revokedAt === null ||
      updatedFamily.revokedAt === null
    ) {
      throw new Error("Session-family revocation verification failed.");
    }

    console.log("\nSESSION REVOCATION TEST PASSED.");

  } finally {
    await closeDB();
  }
};

testSessionRevocation().catch((error) => {
  console.error("\nSESSION REVOCATION TEST FAILED:", error);
  process.exitCode = 1;
});