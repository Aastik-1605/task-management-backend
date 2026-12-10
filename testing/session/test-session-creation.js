import mongoose from "mongoose";

import { connectDB, closeDB } from "../../src/config/db.js";
import { createAuthSession } from "../../src/services/session.service.js";

const testSessionCreation = async () => {
    const userId = process.env.TEST_USER_ID;

    if (!userId || !mongoose.isValidObjectId(userId)) {
        throw new Error("Provide a valid TEST_USER_ID.");
    }

    try {
        // 1. Connect only to MongoDB.
        // Intentionally do NOT connect Redis.
        await connectDB();

        console.log("\nStarting session creation test...");
        console.log("Redis connection intentionally disabled.");

        // 2. Create an authentication session.
        const result = await createAuthSession(
            new mongoose.Types.ObjectId(userId)
        );

        // 3. Report the MongoDB session details.
        console.log("\nSession creation completed.");

        console.log({
            userId: result.session.userId.toString(),
            tokenId: result.session.tokenId,
            tokenFamilyId: result.session.tokenFamilyId,
            expiresAt: result.session.expiresAt,
            revokedAt: result.session.revokedAt,
        });

        console.log("\nTest completed successfully.");

        // Never print or expose the refresh token.
    } catch (error) {
        console.error("\nSession creation test failed:", error);
        process.exitCode = 1;
    } finally {
        await closeDB();
    }
};

testSessionCreation();