import mongoose from "mongoose";
import {
  generateRefreshTokenSecret,
  generateTokenFamilyId,
  generateTokenId,
  hashRefreshTokenSecret,
  parseRefreshToken,
} from "../utils/token.js";

import {
  createSessionWithTransaction,
  findSessionByTokenId,
  rotateSessionToken,
  createSessionFamilyWithTransaction,
  acquireActiveSessionFamily,
  revokeSessionFamilyWithTransaction,
  revokeAllUserSessionsWithTransaction,
} from "../repositories/session.repository.js";

import {
  createRedisSession,
  rotateRedisSession,
  revokeRedisSessionFamily,
} from "../repositories/sessionRedis.repository.js";
import logger from "../utils/logger.js";

import env from "../config/env.js";
import AppError from "../utils/AppError.js";

const createAuthSession = async (userId) => {
  const tokenId = generateTokenId();
  const secret = generateRefreshTokenSecret();
  const tokenFamilyId = generateTokenFamilyId();
  const refreshToken = `${tokenId}.${secret}`;
  const refreshTokenHash = hashRefreshTokenSecret(secret);
  const expiresAt = new Date(Date.now() + env.SESSION_TTL * 1000);

  const sessionData = {
    userId,
    tokenId,
    refreshTokenHash,
    tokenFamilyId,
    expiresAt,
  };

  const mongoSession = await mongoose.startSession();

  let session;
  try {
    session = await mongoSession.withTransaction(async () => {

      await createSessionFamilyWithTransaction(
        sessionData,
        mongoSession
      );

      const createdSession = await createSessionWithTransaction(
        sessionData,
        mongoSession,
      );

      return createdSession;
    });
  } finally {
    await mongoSession.endSession();
  }

  if (!session) {
    throw new AppError("Session creation failed", 500);
  }

  try {
    await createRedisSession(sessionData);
  } catch (error) {
    logger.error(
      {
        err: error,
        tokenId,
        userId,
      },
      "Failed to create Redis session. MongoDB session remains available."
    );
  }

  return {
    refreshToken,
    session,
  };
};

const validateRefreshToken = async (refreshToken) => {
  const parsedToken = parseRefreshToken(refreshToken);

  if (!parsedToken) {
    throw new AppError("Invalid refresh token", 401);
  }

  const { tokenId, secret } = parsedToken;

  const session = await findSessionByTokenId(tokenId);

  if (!session) {
    throw new AppError("Invalid refresh token", 401);
  }

  const presentedSecretHash = hashRefreshTokenSecret(secret);

  if (presentedSecretHash !== session.refreshTokenHash) {
    throw new AppError("Invalid refresh token", 401);
  }

  if (session.revokedAt !== null) {
    await handleRefreshTokenReuse(session);

    throw new AppError("Refresh token reuse detected. Please log in again.", 401);
  }

  // Reuse-detection

  if (session.expiresAt <= new Date()) {
    throw new AppError("Refresh token has expired", 401);
  }

  
  return session;
};

const revokeAuthSessionFamily = async (tokenFamilyId) => {
  const timestamp = new Date();

  const mongoSession = await mongoose.startSession();

  let mongoResult;

  try {
    mongoResult = await mongoSession.withTransaction(async () => {
      return await revokeSessionFamilyWithTransaction(
        tokenFamilyId,
        timestamp,
        mongoSession
      );
    });
  } finally {
    await mongoSession.endSession();
  }

  if (!mongoResult) {
    throw new AppError("Session revocation failed", 500);
  }

  // Redis synchronization is best-effort.
  try {
    await revokeRedisSessionFamily(tokenFamilyId, timestamp);
  } catch (error) {
    logger.error(
      {
        err: error,
        tokenFamilyId,
        modifiedCount: mongoResult.modifiedCount,
      },
      "Failed to synchronize Redis session-family revocation. MongoDB remains authoritative."
    );
  }

  return mongoResult;
};

const revokeAllAuthSessions = async (userId) => {
  const timestamp = new Date();

  const mongoSession = await mongoose.startSession();

  let mongoResult;

  try {
    mongoResult = await mongoSession.withTransaction(async () => {
      return await revokeAllUserSessionsWithTransaction(userId, timestamp, mongoSession);
    });
  } finally {
    await mongoSession.endSession();
  }

  if (!mongoResult) {
    throw new AppError("All user sessions revocation failed", 500);
  }

  // Redis synchronization is best-effort.
  for (const familyId of mongoResult.familyIds) {
    try {
      await revokeRedisSessionFamily(familyId, timestamp);
    } catch (error) {
      logger.error(
        {
          err: error,
          userId,
          tokenFamilyId: familyId,
        },
        "Failed to synchronize Redis session-family revocation. MongoDB remains authoritative."
      );
    }
  }

  return mongoResult;
};


const handleRefreshTokenReuse = async (session) => {
  let revocationStatus = "revoked";

  try {
    await revokeAuthSessionFamily(session.tokenFamilyId);
  } catch (error) {
    // An already-revoked family needs no further action.
    if (error.code === "SESSION_FAMILY_ALREADY_REVOKED") {
      revocationStatus = "already_revoked";
    } else {
      // Unexpected database or transaction failures must propagate.
      throw error;
    }
  }

  logger.warn(
    {
      event: "refresh_token_reuse_detected",
      tokenId: session.tokenId,
      tokenFamilyId: session.tokenFamilyId,
      userId: session.userId,
      revocationStatus,
    },
    "Refresh token reuse detected."
  );
};


const rotateRefreshToken = async (refreshToken) => {
  const oldSession = await validateRefreshToken(refreshToken);

  const newTokenId = generateTokenId();
  const newSecret = generateRefreshTokenSecret();

  const newRefreshToken = `${newTokenId}.${newSecret}`;

  const newSessionData = {
    userId: oldSession.userId,
    tokenId: newTokenId,
    refreshTokenHash: hashRefreshTokenSecret(newSecret),
    tokenFamilyId: oldSession.tokenFamilyId,
    expiresAt: oldSession.expiresAt,
  };

  const mongoSession = await mongoose.startSession();

  const now = new Date();
  let newSession;
  try {
    newSession = await mongoSession.withTransaction(async () => {
      const acquiredFamily = await acquireActiveSessionFamily(oldSession.tokenFamilyId, mongoSession);

      if(acquiredFamily.matchedCount !== 1){
        throw new AppError("Session family is not active", 401);
      }

      const rotatedSession = await rotateSessionToken(
        oldSession.tokenId,
        newTokenId,
        now,
        mongoSession
      );

      if (!rotatedSession) {
        throw new AppError("Refresh token could not be rotated", 401);
      }

      const createdSession = await createSessionWithTransaction(
        newSessionData,
        mongoSession
      );

      if (!createdSession) {
        throw new AppError("Session rotation failed", 401);
      }

      return createdSession;
    });
  } finally {
    await mongoSession.endSession();
  }

  if (!newSession) {
    throw new AppError("Session rotation failed", 500);
  }

  try {
    await rotateRedisSession(oldSession, newSessionData, now);
  } catch (error) {
    logger.error(
      {
        err: error,
        oldTokenId: oldSession.tokenId,
        newTokenId,
        userId: oldSession.userId,
      },
      "Failed to rotate Redis session. MongoDB session remains available."
    );
  }

  return {
    refreshToken: newRefreshToken,
    session: newSession,
  };
};


export { 
  createAuthSession, 
  validateRefreshToken, 
  rotateRefreshToken, 
  revokeAuthSessionFamily,
  revokeAllAuthSessions,
};
