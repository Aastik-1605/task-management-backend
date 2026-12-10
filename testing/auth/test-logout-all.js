import mongoose from "mongoose";

import { connectDB, closeDB } from "../../src/config/db.js";

import {
  createAuthSession,
  revokeAllAuthSessions,
} from "../../src/services/session.service.js";

import {
  findSessionByTokenId,
  findSessionFamilyById,
} from "../../src/repositories/session.repository.js";

const testLogoutAll = async () => {
  console.log("\nStarting logout-all test...");

  const userId = new mongoose.Types.ObjectId(
    "6a8fce2be1680cac3badfbd0"
  );

  await connectDB();

  try {
    // Create two independent session families.
    const first = await createAuthSession(userId);
    const second = await createAuthSession(userId);

    console.log("\nTwo independent sessions created.");

    // Revoke every active session belonging to the user.
    const result = await revokeAllAuthSessions(userId);

    console.log("\nLogout-all operation completed.");

    // Verify both sessions.
    const firstSession = await findSessionByTokenId(
      first.session.tokenId
    );

    const secondSession = await findSessionByTokenId(
      second.session.tokenId
    );

    // Verify both families.
    const firstFamily = await findSessionFamilyById(
      first.session.tokenFamilyId
    );

    const secondFamily = await findSessionFamilyById(
      second.session.tokenFamilyId
    );

    console.table({
      firstSessionRevoked: firstSession.revokedAt !== null,
      secondSessionRevoked: secondSession.revokedAt !== null,
      firstFamilyRevoked: firstFamily.revokedAt !== null,
      secondFamilyRevoked: secondFamily.revokedAt !== null,
      familyIdsReturned: result.familyIds.length,
    });

    if (
      firstSession.revokedAt === null ||
      secondSession.revokedAt === null ||
      firstFamily.revokedAt === null ||
      secondFamily.revokedAt === null
    ) {
      throw new Error("Logout-all verification failed.");
    }

    console.log("\nLOGOUT-ALL TEST PASSED.");

  } finally {
    await closeDB();
  }
};

testLogoutAll().catch((error) => {
  console.error("\nLOGOUT-ALL TEST FAILED:", error);
  process.exitCode = 1;
});