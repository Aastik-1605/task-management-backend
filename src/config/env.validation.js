import { z } from "zod";

const envSchema = z
  .object({
    // Server
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),

    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),

    // Database
    MONGO_URI: z.string().min(1, "MONGO_URI is required"),

    REDIS_URL: z.string().min(1, "REDIS_URL is required"),

    // Rate limiting
    RATE_LIMIT_WINDOW: z.coerce.number().int().positive().default(60),

    RATE_LIMIT_MAX_REQ: z.coerce.number().int().positive().default(100),

    // Password hashing
    BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(31).default(12),

    // OTP
    OTP_TTL: z.coerce.number().int().positive().default(300),

    OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),

    OTP_RESEND_COOLDOWN: z.coerce.number().int().positive().default(60),

    // JWT
    JWT_ACCESS_SECRET: z
      .string()
      .min(32, "JWT_ACCESS_SECRET must contain at least 32 characters"),

    JWT_ACCESS_EXPIRES_IN: z.string().min(1).default("15m"),

    // Sessions
    SESSION_TTL: z.coerce.number().int().positive().default(2592000),

    // Admin credentials (required only when seeding)
    ADMIN_NAME: z.string().optional(),

    ADMIN_EMAIL: z.string().optional(),

    ADMIN_PASSWORD: z.string().optional(),

    // Email / SMTP Configuration
    SMTP_HOST: z.string().min(1).optional(),

    SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),

    SMTP_USER: z.string().min(1).optional(),

    SMTP_PASSWORD: z.string().min(1).optional(),

    EMAIL_FROM: z.string().email().optional(),

    // CORS
    CORS_ALLOWED_ORIGINS: z.string().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production") {
      const requiredSMTPFields = [
        "SMTP_HOST",
        "SMTP_PORT",
        "SMTP_USER",
        "SMTP_PASSWORD",
        "EMAIL_FROM",
      ];

      for (const field of requiredSMTPFields) {
        if (data[field] === undefined) {
          ctx.addIssue({
            code: "custom",
            path: [field],
            message: `${field} is required in production`,
          });
        }
      }
    }
  });

export { envSchema };
