import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true, 
      index: true,
    },
    
    tokenId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    refreshTokenHash: {
      type: String,
      required: true,
    },

    tokenFamilyId: {
      type: String,
      required: true,
      index: true,
    },

    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },

    revokedAt: {
      type: Date,
      default: null,
    },
    
    replacedByTokenId: {
      type: String,
      default: null,
      index: true,
    },
  },
  { timestamps: true, }
);

export default mongoose.model("Session", sessionSchema);


