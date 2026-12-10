import Session from "../models/session.model.js";
import SessionFamily from "../models/sessionFamily.model.js";
import AppError from "../utils/AppError.js";


const createSession = async (sessionData) => {
  return await Session.create(sessionData);
};

const createSessionWithTransaction = async (sessionData, session) => {
  const [createdSession] = await Session.create(
    [sessionData],
    { session }
  );

  return createdSession;
};


const findSessionByTokenId = async (tokenId) => {
  return await Session.findOne({ tokenId });
};



const rotateSessionToken = async (
  tokenId,
  newTokenId,
  now = new Date(),
  session,
) => {
  return await Session.findOneAndUpdate(
    {
      tokenId,
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        revokedAt: now,
        replacedByTokenId: newTokenId,
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
      session,
    }
  );
};


// SessionFamily Repository methods
const createSessionFamilyWithTransaction = async (familyData, session) => {
  const [createdFamily] = await SessionFamily.create(
    [
      {
        _id: familyData.tokenFamilyId,
        userId: familyData.userId,
      },
    ],
    { session },
  );

  return createdFamily;
};

const findSessionFamilyById = async (tokenFamilyId) => {
  return await SessionFamily.findById(tokenFamilyId);
};

const acquireActiveSessionFamily = async (tokenFamilyId, session) => {
  return await SessionFamily.updateOne(
    {
      _id: tokenFamilyId,
      revokedAt: null,
    },
    {
      $inc: {
        version: 1,
      },
    },
    { session }
  );
};

const revokeSessionFamilyWithTransaction = async (
  tokenFamilyId,
  revokedAt,
  session
) => {
  const revokedFamily = await SessionFamily.findOneAndUpdate(
    {
      _id: tokenFamilyId,
      revokedAt: null,
    },
    {
      $set: { revokedAt },
      $inc: { version: 1 },
    },
    {
      session,
      returnDocument: "after",
    },
  );

  if(!revokedFamily){
    throw new AppError(
      "Session Family does not exist or was already revoked",
      403,
      {},
      "SESSION_FAMILY_ALREADY_REVOKED"
    );
  }

  return await Session.updateMany(
    {
      tokenFamilyId,
      revokedAt: null,
    },
    {
      $set: { revokedAt },
    },
    { session },
  );
};

const revokeAllUserSessionsWithTransaction = async (
  userId,
  revokedAt,
  session
) => {
  // 1. Find active families.
  const families = await SessionFamily.find(
    { userId, revokedAt: null },
    { _id: 1 },
    { session }
  );

  // 2. Extract family IDs.
  const familyIds = families.map((family) => family._id);

  // 3. Revoke active families and increment their versions.
  await SessionFamily.updateMany(
    {
      userId,
      revokedAt: null,
    },
    {
      $set: { revokedAt },
      $inc: { version: 1 },
    },
    { session }
  );

  // 4. Revoke active sessions.
  const revokedSessions = await Session.updateMany(
    {
      userId,
      revokedAt: null,
    },
    {
      $set: { revokedAt },
    },
    { session }
  );

  // 5. Return both results.
  return {
    familyIds,
    revokedSessions,
  };
};


export { 
  createSession,
  createSessionWithTransaction,
  findSessionByTokenId,
  rotateSessionToken,
  createSessionFamilyWithTransaction,
  findSessionFamilyById,
  acquireActiveSessionFamily,
  revokeSessionFamilyWithTransaction,
  revokeAllUserSessionsWithTransaction,
};