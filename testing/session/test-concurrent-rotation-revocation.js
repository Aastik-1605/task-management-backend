import mongoose from "mongoose";
import assert from "node:assert/strict";

import { connectDB, closeDB } from "../../src/config/db.js";

import {
    createAuthSession,
    rotateRefreshToken,
    revokeAuthSessionFamily,
} from "../../src/services/session.service.js";

import {
    findSessionByTokenId,
    findSessionFamilyById,
} from "../../src/repositories/session.repository.js";


const testConcurrentRotationRevocation = async () => {
    const userId = process.env.TEST_USER_ID;

    if (!userId || !mongoose.isValidObjectId(userId)) {
        throw new Error("Provide a valid TEST_USER_ID.");
    }

    try {
        // 1. Connect to MongoDB only.
        // Redis intentionally remains disconnected.
        await connectDB();

        console.log("\nStarting concurrent rotation-revocation test...");

        // 2. Create a fresh authentication session.
        const initialSession = await createAuthSession(
            new mongoose.Types.ObjectId(userId)
        );

        const oldTokenId = initialSession.session.tokenId;
        const tokenFamilyId = initialSession.session.tokenFamilyId;

        console.log("\nInitial session created.");

        // 3. Execute rotation and family revocation concurrently.
        const results = await Promise.allSettled([
            rotateRefreshToken(initialSession.refreshToken),
            revokeAuthSessionFamily(tokenFamilyId),
        ]);

        const rotationResult = results[0];
        const revocationResult = results[1];

        console.log("\nConcurrent operations completed.");

        console.table({
            rotation: rotationResult.status,
            revocation: revocationResult.status,
        });

        // 4. Family revocation must succeed.
        assert.equal(
            revocationResult.status,
            "fulfilled",
            "Session-family revocation should succeed."
        );

        // 5. Retrieve the family from MongoDB.
        const family = await findSessionFamilyById(tokenFamilyId);

        assert.ok(family, "Session family should exist.");

        assert.ok(
            family.revokedAt,
            "Session family should be revoked."
        );

        // 6. Retrieve the original session.
        const oldSession = await findSessionByTokenId(oldTokenId);

        assert.ok(oldSession, "Original session should exist.");

        assert.ok(
            oldSession.revokedAt,
            "Original session should be revoked."
        );

        // 7. If rotation succeeded, verify its replacement.
        let replacementSession = null;

        if (rotationResult.status === "fulfilled") {
            const newTokenId = rotationResult.value.session.tokenId;

            replacementSession = await findSessionByTokenId(newTokenId);

            assert.ok(
                replacementSession,
                "Replacement session should exist if rotation succeeded."
            );

            assert.ok(
                replacementSession.revokedAt,
                "Replacement session must also be revoked."
            );

            assert.equal(
                replacementSession.tokenFamilyId,
                tokenFamilyId,
                "Replacement must belong to the original family."
            );
        }

        // 8. Verify every session in the family is revoked.
        const Session = mongoose.model("Session");

        const activeSessions = await Session.countDocuments({
            tokenFamilyId,
            revokedAt: null,
        });

        assert.equal(
            activeSessions,
            0,
            "No active sessions should remain in the revoked family."
        );

        console.log("\nMongoDB concurrency verification successful.");

        console.table({
            tokenFamilyId,
            familyRevoked: Boolean(family.revokedAt),
            originalSessionRevoked: Boolean(oldSession.revokedAt),
            rotationSucceeded: rotationResult.status === "fulfilled",
            replacementSessionRevoked:
                replacementSession
                    ? Boolean(replacementSession.revokedAt)
                    : "Not created",
            activeSessions,
        });

        console.log("\nCONCURRENT ROTATION-REVOCATION TEST PASSED.");

    } catch (error) {
        console.error(
            "\nCONCURRENT ROTATION-REVOCATION TEST FAILED:",
            error
        );

        process.exitCode = 1;

    } finally {
        await closeDB();
    }
};

testConcurrentRotationRevocation();
