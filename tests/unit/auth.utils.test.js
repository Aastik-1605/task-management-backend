import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import env from "../../src/config/env.js";

import {
  hashPassword,
  comparePassword,
  hashOTP,
  compareOTP,
} from "../../src/utils/password.js";

import generateOTP from "../../src/utils/otp.js";

import {
  generateAccessToken,
  generateTokenId,
  generateRefreshTokenSecret,
  hashRefreshTokenSecret,
  generateTokenFamilyId,
  parseRefreshToken,
} from "../../src/utils/token.js";

const testUser = {
  _id: "507f1f77bcf86cd799439011",
  role: "user",
};

test("Authentication utility tests", async (t) => {

  // PASSWORD UTILITIES
  await t.test("Password utilities", async (t) => {

    await t.test("should hash a password", async () => {
      const password = "TestPassword123!";

      const hashedPassword = await hashPassword(password);

      assert.notEqual(hashedPassword, password);
      assert.ok(typeof hashedPassword === "string");
      assert.ok(hashedPassword.length > 0);
    });

    await t.test("should verify the correct password", async () => {
      const password = "TestPassword123!";

      const hashedPassword = await hashPassword(password);

      const result = await comparePassword(
        password,
        hashedPassword
      );

      assert.equal(result, true);
    });

    await t.test("should reject an incorrect password", async () => {
      const hashedPassword = await hashPassword(
        "TestPassword123!"
      );

      const result = await comparePassword(
        "WrongPassword123!",
        hashedPassword
      );

      assert.equal(result, false);
    });

    await t.test("should generate different hashes for the same password", async () => {
      const password = "TestPassword123!";

      const firstHash = await hashPassword(password);
      const secondHash = await hashPassword(password);

      assert.notEqual(firstHash, secondHash);
    });

    await t.test("should hash an OTP", async () => {
      const otp = "123456";

      const hashedOTP = await hashOTP(otp);

      assert.notEqual(hashedOTP, otp);
      assert.ok(typeof hashedOTP === "string");
    });

    await t.test("should verify the correct OTP", async () => {
      const otp = "123456";

      const hashedOTP = await hashOTP(otp);

      const result = await compareOTP(otp, hashedOTP);

      assert.equal(result, true);
    });

    await t.test("should reject an incorrect OTP", async () => {
      const hashedOTP = await hashOTP("123456");

      const result = await compareOTP(
        "654321",
        hashedOTP
      );

      assert.equal(result, false);
    });

  });

  // OTP GENERATION
  await t.test("OTP generation", async (t) => {

    await t.test("should generate a six-digit numeric OTP", () => {
      const otp = generateOTP();

      assert.match(otp, /^\d{6}$/);
    });

    await t.test("should generate an OTP within the valid range", () => {
      const otp = Number(generateOTP());

      assert.ok(otp >= 100000);
      assert.ok(otp <= 999999);
    });

  });

  // ACCESS TOKEN
  await t.test("Access token utilities", async (t) => {

    await t.test("should generate a valid access token", () => {
      const token = generateAccessToken(testUser);

      assert.ok(typeof token === "string");

      const decoded = jwt.verify(
        token,
        env.JWT_ACCESS_SECRET,
        { algorithms: ["HS256"] }
      );

      assert.equal(decoded.sub, testUser._id);
      assert.equal(decoded.role, testUser.role);
    });

    await t.test("should reject an access token signed with another secret", () => {
      const token = generateAccessToken(testUser);

      assert.throws(() => {
        jwt.verify(token, "wrong-secret");
      });
    });

  });

  // REFRESH TOKEN UTILITIES
  await t.test("Refresh token utilities", async (t) => {

    await t.test("should generate a valid token ID", () => {
      const tokenId = generateTokenId();

      assert.match(
        tokenId,
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      );
    });

    await t.test("should generate a 128-character refresh token secret", () => {
      const secret = generateRefreshTokenSecret();

      assert.match(secret, /^[0-9a-f]{128}$/);
    });

    await t.test("should generate a unique refresh token secret", () => {
      const firstSecret = generateRefreshTokenSecret();
      const secondSecret = generateRefreshTokenSecret();

      assert.notEqual(firstSecret, secondSecret);
    });

    await t.test("should hash a refresh token secret", () => {
      const secret = generateRefreshTokenSecret();

      const hashedSecret = hashRefreshTokenSecret(secret);

      assert.match(hashedSecret, /^[0-9a-f]{64}$/);
      assert.notEqual(hashedSecret, secret);
    });

    await t.test("should generate a valid token family ID", () => {
      const familyId = generateTokenFamilyId();

      assert.match(
        familyId,
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      );
    });

    await t.test("should parse a valid refresh token", () => {
      const tokenId = generateTokenId();
      const secret = generateRefreshTokenSecret();

      const refreshToken = `${tokenId}.${secret}`;

      const result = parseRefreshToken(refreshToken);

      assert.deepEqual(result, {
        tokenId,
        secret,
      });
    });

    await t.test("should reject a refresh token without a separator", () => {
      const result = parseRefreshToken("invalid-token");

      assert.equal(result, null);
    });

    await t.test("should reject an empty refresh token", () => {
      const result = parseRefreshToken("");

      assert.equal(result, null);
    });

    await t.test("should reject a refresh token with an empty secret", () => {
      const result = parseRefreshToken("tokenId.");

      assert.equal(result, null);
    });

    await t.test("should reject a non-string refresh token", () => {
      const result = parseRefreshToken(12345);

      assert.equal(result, null);
    });

  });

});