import mongoose from "mongoose";
import env from "../../src/config/env.js";

import User from "../../src/models/user.model.js";
import { createAuthSession } from "../../src/services/session.service.js";

const test = async () => {
  try {
    await mongoose.connect(env.MONGO_URI);
    console.log("Connected to MongoDB");

    const user = await User.findOne();

    if (!user) {
      throw new Error("No user found. Create a user first.");
    }

    const { refreshToken, session } = await createAuthSession(user._id);

    console.log("\n--- Session Creation Test ---");
    console.log("Refresh Token:", refreshToken);
    console.log("User ID:", session.userId.toString());
    console.log("Token ID:", session.tokenId);
    console.log("Token Family ID:", session.tokenFamilyId);
    console.log("Refresh Token Hash:", session.refreshTokenHash);
    console.log("Refresh Token Hash Length:", session.refreshTokenHash.length);
    console.log("Expires At:", session.expiresAt);
    console.log("Revoked At:", session.revokedAt);

    console.log("\n--- Relationship Checks ---");
    console.log(
      "Token ID matches refresh token:",
      refreshToken.startsWith(`${session.tokenId}.`)
    );
    console.log(
      "Secret length:",
      refreshToken.split(".")[1]?.length
    );

  } catch (error) {
    console.error("\nTEST ERROR:", error);
  } finally {
    await mongoose.disconnect();
    console.log("\nDisconnected from MongoDB");
  }
};

test();
