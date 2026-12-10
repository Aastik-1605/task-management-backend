import env from "../../src/config/env.js";
import { connectDB, closeDB } from "../../src/config/db.js";
import User from "../../src/models/user.model.js";
import { hashPassword } from "../../src/utils/password.js";
import logger from "../../src/utils/logger.js";

const seedAdmin = async () => {
  try {
    if (!env.ADMIN_NAME || !env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
      throw new Error(
        "ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD are required to seed the admin."
      );
    }

    await connectDB();

    const email = env.ADMIN_EMAIL.toLowerCase().trim();

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      if (existingUser.role === "admin") {
        logger.info({ email }, "Admin already exists. Nothing to do.");
        return;
      }

      throw new Error(
        `A non-admin user already exists with email: ${email}. Admin seed aborted.`
      );
    }

    const hashedPassword = await hashPassword(env.ADMIN_PASSWORD);

    await User.create({
      name: env.ADMIN_NAME,
      email,
      password: hashedPassword,
      role: "admin",
      isEmailVerified: true,
      status: "active",
    });

    logger.info({ email }, "Development admin created successfully.");
  } catch (error) {
    logger.error({ err: error }, "Admin seed failed");
    process.exitCode = 1;
  } finally {
    await closeDB();
  }
};

seedAdmin();