import { connectRedis, closeRedis } from "../../src/config/redis.js";
import { createRedisSession } from "../../src/repositories/sessionRedis.repository.js";

const testSession = {
  userId: "test-user-123",
  tokenId: "test-token-123",
  refreshTokenHash: "test-hash",
  tokenFamilyId: "test-family-123",
  expiresAt: new Date(Date.now() + 30 * 60 * 1000),
};

try {
  await connectRedis();

  await createRedisSession(testSession);

  console.log("Session created successfully");
} catch (error) {
  console.error("Session creation failed:", error);
} finally {
  await closeRedis();
}