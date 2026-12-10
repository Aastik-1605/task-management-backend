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


const testConcurrentRefresh = async () => {
    const userId = process.env.TEST_USER_ID;

    if (!userId || !mongoose.isValidObjectId(userId)) {
        throw new Error("Provide a valid TEST_USER_ID.");
    }

    try {
        // 1. Connect to MongoDB only.
        // Redis is intentionally NOT connected.
        await connectDB();

        console.log("\nStarting concurrent refresh test...");

        // 2. Create a fresh session.
        const initialSession = await createAuthSession(
            new mongoose.Types.ObjectId(userId)
        );

        const oldTokenId = initialSession.session.tokenId;
        const originalRefreshToken = initialSession.refreshToken;

        console.log("\nInitial session created.");

        // 3. Attempt two concurrent rotations using the SAME token.
        const results = await Promise.allSettled([
            rotateRefreshToken(originalRefreshToken),
            rotateRefreshToken(originalRefreshToken),
        ]);

        // 4. Identify successful and failed requests.
        const successfulRequests = results.filter(
            (result) => result.status === "fulfilled"
        );

        const failedRequests = results.filter(
            (result) => result.status === "rejected"
        );

        console.log("\nConcurrent rotation attempts completed.");

        console.table({
            successfulRequests: successfulRequests.length,
            failedRequests: failedRequests.length,
        });

        // 5. Exactly one rotation must succeed.
        assert.equal(
            successfulRequests.length,
            1,
            "Exactly one concurrent refresh request should succeed."
        );

        assert.equal(
            failedRequests.length,
            1,
            "Exactly one concurrent refresh request should fail."
        );

        // 6. Retrieve the original session.
        const oldSession = await findSessionByTokenId(oldTokenId);

        assert.ok(oldSession, "Original session should exist.");

        assert.ok(
            oldSession.revokedAt,
            "Original session should be revoked."
        );

        assert.ok(
            oldSession.replacedByTokenId,
            "Original session should reference its replacement."
        );

        // 7. Retrieve the winning replacement.
        const newTokenId = oldSession.replacedByTokenId;

        const newSession = await findSessionByTokenId(newTokenId);

        assert.ok(
            newSession,
            "Winning replacement session should exist."
        );

        assert.equal(
            newSession.revokedAt,
            null,
            "Winning replacement session should remain active."
        );

        assert.equal(
            newSession.tokenFamilyId,
            oldSession.tokenFamilyId,
            "Both sessions should belong to the same family."
        );

        // 8. Verify the successful response matches the persisted session.
        const winningResult = successfulRequests[0].value;

        assert.equal(
            winningResult.session.tokenId,
            newTokenId,
            "Successful request should return the persisted replacement."
        );

        console.log("\nMongoDB concurrency verification successful.");

        console.table({
            oldTokenId,
            newTokenId,
            tokenFamilyId: newSession.tokenFamilyId,
            oldSessionRevoked: Boolean(oldSession.revokedAt),
            newSessionActive: newSession.revokedAt === null,
            successfulRequests: successfulRequests.length,
            failedRequests: failedRequests.length,
        });

        console.log("\nCONCURRENT REFRESH TEST PASSED.");

        // Never print refresh-token secrets.

    } catch (error) {
        console.error("\nCONCURRENT REFRESH TEST FAILED:", error);
        process.exitCode = 1;
    } finally {
        await closeDB();
    }
};

testConcurrentRefresh();

