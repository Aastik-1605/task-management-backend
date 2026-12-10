import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import crypto from "crypto";

const generateAccessToken = (user) => {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    env.JWT_ACCESS_SECRET,
    {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      algorithm: "HS256",
    },
  );
};

const generateTokenId = () => {
  return crypto.randomUUID();
};

const generateRefreshTokenSecret = () => {
  return crypto.randomBytes(64).toString("hex");
};


const hashRefreshTokenSecret = (refreshTokenSecret) => {
  return crypto
    .createHash("sha256")
    .update(refreshTokenSecret)
    .digest("hex");
}

const generateTokenFamilyId = () => {
  return crypto.randomUUID();
};

const parseRefreshToken = (refreshToken) => {
  if(!refreshToken || typeof refreshToken !== 'string') return null;
  
  const parts = refreshToken.split('.');

  if(parts.length !== 2 || !parts[0] || !parts[1]) return null;

  return {
    tokenId: parts[0],
    secret: parts[1],
  };

};

export { 
  generateAccessToken, 
  generateTokenId,
  generateRefreshTokenSecret,
  hashRefreshTokenSecret,
  generateTokenFamilyId,
  parseRefreshToken,
};