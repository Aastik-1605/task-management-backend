import mongoose from 'mongoose';

const USER_ROLES = {
  USER: "user",
  ADMIN: "admin",
  MANAGER: "manager", // future scope
};

const userSchema =  new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      index: true,
      unique: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      select: false,
    },

    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      default: USER_ROLES.USER,
    },

    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    status: {
      type: String,
      enum: ["active", "inactive", "suspended", "deleted"],
      default: "inactive",
    }
  },
   { timestamps: true},
);

export default mongoose.model("User", userSchema);