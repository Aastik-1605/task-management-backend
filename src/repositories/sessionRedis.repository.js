import { client } from "../config/redis.js";
import { 
  getSessionKey,  
  getSessionFamilyKey, 
  createSessionScript, 
  rotateRedisSessionScript,
  revokeRedisSessionFamilyScript,
} from "../utils/sessionRedis.utils.js";

const createRedisSession = async (sessionData) => {
  const key = getSessionKey(sessionData.tokenId);
  const familyKey = getSessionFamilyKey(sessionData.tokenFamilyId);

   // Atomically create the Redis Hash and set its expiration.
   const result = await client.eval(createSessionScript, {
    keys: [key, familyKey],
    arguments: [
      sessionData.userId.toString(),
      sessionData.tokenId,
      sessionData.refreshTokenHash,
      sessionData.tokenFamilyId,
      sessionData.expiresAt.getTime().toString(),
    ],
  });

  if (result === 0) {
    throw new Error("Session expired before Redis creation");
  }

  if (result === -1) {
    throw new Error("Redis session already exists");
  }

  if (result === -2) {
    throw new Error("Unexpected Redis family key type");
  }

  if (result === -4) {
    throw new Error("Invalid expiration timestamp");
  }

  if (result !== 1) {
    throw new Error("Unexpected Redis session creation result");
  }

  return result;
};


const getRedisSession = async (tokenId) => {
  // Generate session key
  const key = getSessionKey(tokenId);

  // Retrieve session Hash from Redis
  const session = await client.hGetAll(key);

  if (Object.keys(session).length === 0) {
    return null;
  }

  // Return session data
  return session;
};


const rotateRedisSession = async (
  oldSession,
  newSessionData,
  revokedAt
) => {
  const oldSessionKey = getSessionKey(oldSession.tokenId);
  const newSessionKey = getSessionKey(newSessionData.tokenId);
  const familyKey = getSessionFamilyKey(oldSession.tokenFamilyId);

  const result = await client.eval(rotateRedisSessionScript, {
    keys: [oldSessionKey, newSessionKey, familyKey],
    arguments: [
      newSessionData.userId.toString(),             // ARGV[1]
      newSessionData.tokenId,                       // ARGV[2]
      newSessionData.refreshTokenHash,              // ARGV[3]
      newSessionData.tokenFamilyId,                 // ARGV[4]
      newSessionData.expiresAt.getTime().toString(),// ARGV[5]
      revokedAt.getTime().toString(),               // ARGV[6]
      newSessionData.tokenId,                       // ARGV[7]
      oldSession.tokenId,                           // ARGV[8]
      oldSession.tokenFamilyId,                     // ARGV[9]
      oldSession.userId.toString(),                 // ARGV[10]
    ],
  });

  if (result === 0) {
    throw new Error("Session expired before Redis rotation");
  }

  if (result === -1) {
    throw new Error("New Redis session already exists");
  }

  if (result === -2) {
    throw new Error("Unexpected Redis key type");
  }

  if (result === -3) {
    throw new Error("Old Redis session identity mismatch");
  }

  if (result === -4) {
    throw new Error("Invalid expiration timestamp");
  }

  if (result !== 1) {
    throw new Error("Unexpected Redis session rotation result");
  }

  return result;
};


const revokeRedisSessionFamily = async (tokenFamilyId, revokedAt = new Date()) => {
  
  const familyKey = getSessionFamilyKey(tokenFamilyId);
  const result = await client.eval(revokeRedisSessionFamilyScript, {
    keys: [familyKey],
    arguments:[
      revokedAt.getTime().toString(),  //ARGV[1]
    ],
  });

  if (result === -1) {
    throw new Error("Redis session family does not exist");
  }

  if (result === -2) {
    throw new Error("Unexpected Redis session-family key type");
  }

  if (result !== 1) {
    throw new Error("Unexpected Redis session-family revocation result");
  }

  return result;
};


export {
  createRedisSession, 
  getRedisSession,
  rotateRedisSession,
  revokeRedisSessionFamily,
};