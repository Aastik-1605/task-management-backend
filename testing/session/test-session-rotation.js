import mongoose from "mongoose";
import assert from "node:assert/strict";

import { connectDB, closeDB } from "../../src/config/db.js";

import {
    createAuthSession,
    rotateRefreshToken,
} from "../../src/services/session.service.js";

import {
    findSessionByTokenId,
} from "../../src/repositories/session.repository.js";


const testSessionRotation = async () => {
    const userId = process.env.TEST_USER_ID;

    if (!userId || !mongoose.isValidObjectId(userId)) {
        throw new Error("Provide a valid TEST_USER_ID.");
    }

    try {
        // 1. Connect to MongoDB only.
        // Redis is intentionally NOT connected.
        await connectDB();

        console.log("\nStarting session rotation test...");
        console.log("Redis connection intentionally disabled.");

        // 2. Create a fresh session.
        const initialSession = await createAuthSession(
            new mongoose.Types.ObjectId(userId)
        );

        const oldTokenId = initialSession.session.tokenId;

        console.log("\nInitial MongoDB session created.");

        // 3. Rotate its refresh token.
        const rotatedSession = await rotateRefreshToken(
            initialSession.refreshToken
        );

        const newTokenId = rotatedSession.session.tokenId;

        console.log("\nRefresh-token rotation completed.");

        // 4. Retrieve both persisted sessions from MongoDB.
        const oldSession = await findSessionByTokenId(oldTokenId);

        const newSession = await findSessionByTokenId(newTokenId);

        // 5. Verify old session was revoked.
        assert.ok(oldSession, "Old session should exist.");

        assert.ok(
            oldSession.revokedAt,
            "Old session should be revoked."
        );

        assert.equal(
            oldSession.replacedByTokenId,
            newTokenId,
            "Old session should reference the replacement token."
        );

        // 6. Verify new session is active.
        assert.ok(newSession, "New session should exist.");

        assert.equal(
            newSession.revokedAt,
            null,
            "New session should remain active."
        );

        assert.equal(
            newSession.tokenFamilyId,
            oldSession.tokenFamilyId,
            "Both sessions should belong to the same family."
        );

        console.log("\nMongoDB verification successful.");

        console.table({
            oldTokenId,
            newTokenId,
            tokenFamilyId: newSession.tokenFamilyId,
            oldSessionRevoked: Boolean(oldSession.revokedAt),
            newSessionActive: newSession.revokedAt === null,
        });

        console.log("\nSESSION ROTATION TEST PASSED.");

        // Never print refresh-token secrets.
    } catch (error) {
        console.error("\nSESSION ROTATION TEST FAILED:", error);
        process.exitCode = 1;
    } finally {
        await closeDB();
    }
};

testSessionRotation();