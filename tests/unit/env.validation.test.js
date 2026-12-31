import test from "node:test";
import assert from "node:assert/strict";

import { envSchema } from "../../src/config/env.validation.js";

const validEnv = {
  MONGO_URI: "mongodb://localhost:27017/test",
  REDIS_URL: "redis://localhost:6379",
  JWT_ACCESS_SECRET: "a".repeat(32),
};

test("Environment validation", async (t) => {

  await t.test("should accept valid required environment variables", () => {
    const result = envSchema.safeParse(validEnv);

    assert.equal(result.success, true);
  });

  await t.test("should apply default environment values", () => {
    const result = envSchema.safeParse(validEnv);

    assert.equal(result.success, true);

    assert.equal(result.data.PORT, 5000);
    assert.equal(result.data.NODE_ENV, "development");
    assert.equal(result.data.RATE_LIMIT_WINDOW, 60);
    assert.equal(result.data.RATE_LIMIT_MAX_REQ, 100);
    assert.equal(result.data.BCRYPT_SALT_ROUNDS, 12);
    assert.equal(result.data.OTP_TTL, 300);
    assert.equal(result.data.OTP_MAX_ATTEMPTS, 5);
    assert.equal(result.data.OTP_RESEND_COOLDOWN, 60);
    assert.equal(result.data.JWT_ACCESS_EXPIRES_IN, "15m");
    assert.equal(result.data.SESSION_TTL, 2592000);
    assert.equal(result.data.CORS_ALLOWED_ORIGINS, "");
  });

  await t.test("should reject missing required environment variables", () => {
    const result = envSchema.safeParse({});

    assert.equal(result.success, false);

    const invalidFields = result.error.issues.map(
      (issue) => issue.path[0]
    );

    assert.ok(invalidFields.includes("MONGO_URI"));
    assert.ok(invalidFields.includes("REDIS_URL"));
    assert.ok(invalidFields.includes("JWT_ACCESS_SECRET"));
  });

  await t.test("should reject a JWT secret shorter than 32 characters", () => {
    const result = envSchema.safeParse({
      ...validEnv,
      JWT_ACCESS_SECRET: "short-secret",
    });

    assert.equal(result.success, false);
  });

  await t.test("should reject an invalid NODE_ENV value", () => {
    const result = envSchema.safeParse({
      ...validEnv,
      NODE_ENV: "staging",
    });

    assert.equal(result.success, false);
  });

  await t.test("should reject a PORT below the valid range", () => {
    const result = envSchema.safeParse({
      ...validEnv,
      PORT: "0",
    });

    assert.equal(result.success, false);
  });

  await t.test("should reject a PORT above the valid range", () => {
    const result = envSchema.safeParse({
      ...validEnv,
      PORT: "65536",
    });

    assert.equal(result.success, false);
  });

  await t.test("should convert numeric environment variables to numbers", () => {
    const result = envSchema.safeParse({
      ...validEnv,
      PORT: "4000",
      BCRYPT_SALT_ROUNDS: "10",
      OTP_TTL: "600",
    });

    assert.equal(result.success, true);

    assert.equal(result.data.PORT, 4000);
    assert.equal(result.data.BCRYPT_SALT_ROUNDS, 10);
    assert.equal(result.data.OTP_TTL, 600);
  });

  await t.test("should reject production configuration without SMTP variables", () => {
    const result = envSchema.safeParse({
      ...validEnv,
      NODE_ENV: "production",
    });

    assert.equal(result.success, false);

    const invalidFields = result.error.issues.map(
      (issue) => issue.path[0]
    );

    assert.ok(invalidFields.includes("SMTP_HOST"));
    assert.ok(invalidFields.includes("SMTP_PORT"));
    assert.ok(invalidFields.includes("SMTP_USER"));
    assert.ok(invalidFields.includes("SMTP_PASSWORD"));
    assert.ok(invalidFields.includes("EMAIL_FROM"));
  });

  await t.test("should accept production configuration with valid SMTP variables", () => {
    const result = envSchema.safeParse({
      ...validEnv,
      NODE_ENV: "production",
      SMTP_HOST: "smtp.example.com",
      SMTP_PORT: "587",
      SMTP_USER: "test-user",
      SMTP_PASSWORD: "test-password",
      EMAIL_FROM: "noreply@example.com",
    });

    assert.equal(result.success, true);
    assert.equal(result.data.SMTP_PORT, 587);
  });

  await t.test("should reject an invalid EMAIL_FROM address", () => {
    const result = envSchema.safeParse({
      ...validEnv,
      EMAIL_FROM: "invalid-email",
    });

    assert.equal(result.success, false);
  });

});