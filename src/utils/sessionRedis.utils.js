const getSessionKey = (tokenId) => {
  return `session:${tokenId}`;
};

const getSessionFamilyKey = (familyId) => {
  return `session-family:${familyId}`;
};

const createSessionScript = `
  local redisTime = redis.call("TIME")

  local currentTime = (tonumber(redisTime[1]) * 1000)
                   + math.floor(tonumber(redisTime[2]) / 1000)

  local expiresAt = tonumber(ARGV[5])

  if not expiresAt then
    return -4
  end

  if expiresAt <= currentTime then
    return 0
  end

  local ttl = math.floor((expiresAt - currentTime) / 1000)

  if ttl <= 0 then
    return 0
  end

  if redis.call("EXISTS", KEYS[1]) == 1 then
    return -1
  end

  local familyKeyType = redis.call("TYPE", KEYS[2]).ok

  if familyKeyType ~= "set" and familyKeyType ~= "none" then
    return -2
  end

  redis.call("HSET", KEYS[1],
    "userId", ARGV[1],
    "tokenId", ARGV[2],
    "refreshTokenHash", ARGV[3],
    "tokenFamilyId", ARGV[4],
    "expiresAt", ARGV[5],
    "revokedAt", "",
    "replacedByTokenId", ""
  )

  redis.call("EXPIRE", KEYS[1], ttl)

  redis.call("SADD", KEYS[2], ARGV[2])
  redis.call("EXPIRE", KEYS[2], ttl)

  return 1
`;

const rotateRedisSessionScript = `
  local redisTime = redis.call("TIME")

  local currentTime = (tonumber(redisTime[1]) * 1000)
                  + math.floor(tonumber(redisTime[2]) / 1000)

  local expiresAt = tonumber(ARGV[5])

  if not expiresAt then
    return -4
  end

  if expiresAt <= currentTime then
    return 0
  end

  local ttl = math.floor((expiresAt - currentTime) / 1000)

  if ttl <= 0 then
    return 0
  end

  if redis.call("EXISTS", KEYS[2]) == 1 then
    return -1
  end

  local oldSessionType = redis.call("TYPE", KEYS[1]).ok

  if oldSessionType ~= "hash" and oldSessionType ~= "none" then
    return -2
  end

  local newSessionType = redis.call("TYPE", KEYS[2]).ok

  if newSessionType ~= "none" then
    return -2
  end

  local familyKeyType = redis.call("TYPE", KEYS[3]).ok

  if familyKeyType ~= "set" and familyKeyType ~= "none" then
    return -2
  end

  if redis.call("EXISTS", KEYS[1]) == 1 then
    local oldTokenId = redis.call("HGET", KEYS[1], "tokenId")
    local oldTokenFamilyId = redis.call("HGET", KEYS[1], "tokenFamilyId")
    local oldUserId = redis.call("HGET", KEYS[1], "userId")

    if oldTokenId ~= ARGV[8] or oldTokenFamilyId ~= ARGV[9] or oldUserId ~= ARGV[10] then
      return -3
    end
  end

  redis.call("HSET", KEYS[2],
    "userId", ARGV[1],
    "tokenId", ARGV[2],
    "refreshTokenHash", ARGV[3],
    "tokenFamilyId", ARGV[4],
    "expiresAt", ARGV[5],
    "revokedAt", "",
    "replacedByTokenId", ""
  )

  redis.call("EXPIRE", KEYS[2], ttl)

  redis.call("SADD", KEYS[3], ARGV[8], ARGV[2])
  redis.call("EXPIRE", KEYS[3], ttl)

  if redis.call("EXISTS", KEYS[1]) == 1 then
    redis.call("HSET", KEYS[1],
      "revokedAt", ARGV[6],
      "replacedByTokenId", ARGV[7]
    )
  end


  return 1
`;

const revokeRedisSessionFamilyScript = `
  
  if redis.call("EXISTS", KEYS[1]) ~= 1 then
    return -1
  end

  local familyKeyType = redis.call("TYPE", KEYS[1]).ok

  if familyKeyType ~= "set" then
    return -2
  end

  local tokenIds = redis.call("SMEMBERS", KEYS[1])

  for _, tokenId in ipairs(tokenIds) do
    local sessionKey = "session:" .. tokenId
    local sessionKeyType = redis.call("TYPE", sessionKey).ok

    if sessionKeyType == "hash" then
      redis.call("HSET", sessionKey, "revokedAt", ARGV[1])
    end

  end

  return 1
`;

export {
  getSessionKey,
  getSessionFamilyKey,
  createSessionScript,
  rotateRedisSessionScript,
  revokeRedisSessionFamilyScript,
};
