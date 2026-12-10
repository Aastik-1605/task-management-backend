import {
  generateAccessToken,
  generateRefreshTokenSecret,
  generateTokenFamilyId,
  generateTokenId,
  hashRefreshTokenSecret,
  parseRefreshToken,
} from "../../src/utils/token.js";

const mockUser = {
  _id: "000000000000000000000001",
  role: "user",
};

console.log("\n--- Access Token ---");
const accessToken = generateAccessToken(mockUser);
console.log("Access Token:", accessToken);

console.log("\n--- Refresh Token Utilities ---");
const tokenId = generateTokenId();
const secret = generateRefreshTokenSecret();
const familyId = generateTokenFamilyId();
const refreshToken = `${tokenId}.${secret}`;
const hash = hashRefreshTokenSecret(secret);

console.log("Token ID:", tokenId);
console.log("Secret length:", secret.length);
console.log("Token Family ID:", familyId);
console.log("Refresh Token:", refreshToken);
console.log("Refresh Token Hash:", hash);
console.log("Hash length:", hash.length);

console.log("\n--- Refresh Token Parser ---");
console.log("Valid:", parseRefreshToken(refreshToken));
console.log("No separator:", parseRefreshToken("invalidtoken"));
console.log("Empty secret:", parseRefreshToken(`${tokenId}.`));
console.log("Empty tokenId:", parseRefreshToken(`.${secret}`));
console.log("Empty value:", parseRefreshToken(""));
console.log("Non-string:", parseRefreshToken(null));
