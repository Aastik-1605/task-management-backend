import "dotenv/config";

import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

// --------------------------------------------------
// 1. Validate isolated test infrastructure
// --------------------------------------------------

const testMongoUri = process.env.TEST_MONGO_URI;
const testRedisUrl = process.env.TEST_REDIS_URL;

if (!testMongoUri || !testRedisUrl) {
  throw new Error("TEST_MONGO_URI and TEST_REDIS_URL must be configured.");
}

const mongoUrl = new URL(testMongoUri);
const redisUrl = new URL(testRedisUrl);

const databaseName = mongoUrl.pathname.slice(1);

const allowedMongoHosts = ["localhost", "127.0.0.1"];
const allowedMongoPorts = ["27018"];

const allowedRedisHosts = ["localhost", "127.0.0.1"];
const allowedRedisPorts = ["6380"];

if (
  databaseName !== "task-management-test" ||
  !allowedMongoHosts.includes(mongoUrl.hostname) ||
  !allowedMongoPorts.includes(mongoUrl.port) ||
  mongoUrl.searchParams.get("replicaSet") !== "rs0"
) {
  throw new Error("Unsafe MongoDB test configuration.");
}

if (
  !allowedRedisHosts.includes(redisUrl.hostname) ||
  !allowedRedisPorts.includes(redisUrl.port)
) {
  throw new Error("Unsafe Redis test configuration.");
}

// Override application configuration before importing its modules.
process.env.MONGO_URI = testMongoUri;
process.env.REDIS_URL = testRedisUrl;

// --------------------------------------------------
// 2. Import application modules
// --------------------------------------------------

const { createAuthSession, rotateRefreshToken } = await import(
  "../../../src/services/session.service.js"
);

const { default: Session } = await import(
  "../../../src/models/session.model.js"
);

const { default: SessionFamily } = await import(
  "../../../src/models/sessionFamily.model.js"
);

const { findSessionByTokenId } = await import(
  "../../../src/repositories/session.repository.js"
);

const { client, connectRedis, closeRedis } = await import(
  "../../../src/config/redis.js"
);

const { getRedisSession } = await import(
  "../../../src/repositories/sessionRedis.repository.js"
);

const { getSessionKey, getSessionFamilyKey } = await import(
  "../../../src/utils/sessionRedis.utils.js"
);

// --------------------------------------------------
// 3. Concurrent refresh integration test
// --------------------------------------------------

test("concurrent refresh requests must maintain consistent MongoDB and Redis session state", async () => {
  const userId = new mongoose.Types.ObjectId();

  let oldTokenId;
  let newTokenId;
  let tokenFamilyId;

  try {
    // Connect to isolated infrastructure.
    await mongoose.connect(testMongoUri);
    await connectRedis();

    assert.equal(
      mongoose.connection.name,
      "task-management-test",
      "Connected to an unexpected MongoDB database."
    );

    assert.equal(client.isReady, true, "Redis is not ready.");

    // Create initial session in MongoDB and Redis.
    const initialSession = await createAuthSession(userId);

    oldTokenId = initialSession.session.tokenId;
    tokenFamilyId = initialSession.session.tokenFamilyId;

    const originalRefreshToken = initialSession.refreshToken;

    // Execute two concurrent refresh requests.
    const results = await Promise.allSettled([
      rotateRefreshToken(originalRefreshToken),
      rotateRefreshToken(originalRefreshToken),
    ]);

    const successfulRequests = results.filter(
      (result) => result.status === "fulfilled"
    );

    const failedRequests = results.filter(
      (result) => result.status === "rejected"
    );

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

    // --------------------------------------------------
    // 4. Verify MongoDB state
    // --------------------------------------------------

    const oldSession = await findSessionByTokenId(oldTokenId);

    assert.ok(oldSession, "Original MongoDB session should exist.");

    assert.ok(
      oldSession.revokedAt,
      "Original MongoDB session should be revoked."
    );

    assert.ok(
      oldSession.replacedByTokenId,
      "Original session should reference its replacement."
    );

    const replacementSessions = await Session.find({
      tokenFamilyId,
      tokenId: { $ne: oldTokenId },
    });

    assert.equal(
      replacementSessions.length,
      1,
      "Exactly one replacement session should exist in MongoDB."
    );

    const newSession = replacementSessions[0];

    newTokenId = newSession.tokenId;

    assert.equal(
      oldSession.replacedByTokenId,
      newTokenId,
      "Original session must reference the replacement."
    );

    assert.equal(
      newSession.revokedAt,
      null,
      "Replacement MongoDB session should remain active."
    );

    assert.equal(
      newSession.tokenFamilyId,
      tokenFamilyId,
      "Replacement must belong to the original family."
    );

    const sessionFamily = await SessionFamily.findById(tokenFamilyId);

    assert.ok(sessionFamily, "Session family should exist.");

    assert.equal(
      sessionFamily.revokedAt,
      null,
      "Session family should remain active."
    );

    // --------------------------------------------------
    // 5. Verify Redis state
    // --------------------------------------------------

    const oldRedisSession = await getRedisSession(oldTokenId);
    const newRedisSession = await getRedisSession(newTokenId);

    assert.ok(oldRedisSession, "Original Redis session should exist.");

    assert.ok(newRedisSession, "Replacement Redis session should exist.");

    assert.ok(
      oldRedisSession.revokedAt,
      "Original Redis session should be revoked."
    );

    assert.equal(
      oldRedisSession.replacedByTokenId,
      newTokenId,
      "Original Redis session should reference its replacement."
    );

    assert.equal(
      newRedisSession.revokedAt,
      "",
      "Replacement Redis session should remain active."
    );

    assert.equal(
      newRedisSession.tokenFamilyId,
      tokenFamilyId,
      "Redis replacement must belong to the original family."
    );

    const familyKey = getSessionFamilyKey(tokenFamilyId);

    const familyTokenIds = await client.sMembers(familyKey);

    assert.equal(
      familyTokenIds.length,
      2,
      "Redis family should contain exactly two session IDs."
    );

    assert.ok(
      familyTokenIds.includes(oldTokenId),
      "Redis family should contain the original token ID."
    );

    assert.ok(
      familyTokenIds.includes(newTokenId),
      "Redis family should contain the replacement token ID."
    );

    // --------------------------------------------------
    // 6. Verify winning response
    // --------------------------------------------------

    const winningResult = successfulRequests[0].value;

    assert.equal(
      winningResult.session.tokenId,
      newTokenId,
      "Successful response must match the persisted replacement."
    );

    console.log("\nConcurrent refresh integration test passed.");
  } finally {
    // Clean up only records and keys created by this test.
    if (client.isReady && tokenFamilyId) {
      const familyKey = getSessionFamilyKey(tokenFamilyId);

      // Retrieve every token ID associated with this test family.
      const familyTokenIds = await client.sMembers(familyKey);

      const redisKeys = [
        ...familyTokenIds.map(getSessionKey),
        ...(oldTokenId ? [getSessionKey(oldTokenId)] : []),
        ...(newTokenId ? [getSessionKey(newTokenId)] : []),
        familyKey,
      ];
      await client.del([...new Set(redisKeys)]);
    }

    if (mongoose.connection.readyState === 1) {
      await Session.deleteMany({ userId });
      await SessionFamily.deleteMany({ userId });
    }
    await closeRedis();
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
});
