import mongoose from "mongoose";

const sessionFamilySchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true, 
      index: true,
    },

    revokedAt: {
      type: Date,
      default: null,
    },

    version: {
      type: Number,
      default: 0,
      min: 0,
    }
  },
  { timestamps: true, },
);

export default mongoose.model("SessionFamily", sessionFamilySchema);