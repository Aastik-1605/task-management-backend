import { 
  createUser, 
  findUserByEmail, 
  findUserById, 
  updateUser 
} from "../repositories/auth.repository.js";

import { 
  comparePassword, 
  hashPassword 
} from "../utils/password.js";

import { 
  createOTPChallenge, 
  verifyOTP, 
  acquireOTPResendCooldown, 
  releaseOTPResendCooldown  
} from "./otp.service.js";

import { 
  createAuthSession,
  validateRefreshToken,
  rotateRefreshToken,
  revokeAuthSessionFamily,
  revokeAllAuthSessions,
} from "./session.service.js";


import sendOTPEmail from "./email.service.js";
import AppError from "../utils/AppError.js";

import { 
  generateAccessToken 
} from "../utils/token.js";


const registerService = async ({name, email, password}) => {
  const existingUser = await findUserByEmail(email);

  if(existingUser){
    throw new AppError("Email is already registered", 409);
  }

  const hashedPassword = await hashPassword(password);

  const userData = {
    name, 
    email, 
    password: hashedPassword,
  };

  const newUser = await createUser(userData);

  const userId = newUser._id;
  const otp = await createOTPChallenge(userId);
  await sendOTPEmail(email, otp);

  return {
    userId: newUser._id,
  };
  
};


const verifyOTPService = async (userId, enteredOTP) => {
  const isOTPVerified = await verifyOTP(userId, enteredOTP);

  if(!isOTPVerified){
    throw new AppError( "Invalid or expired OTP", 400 );
  }


  const updatedUser = await updateUser(userId, {
    isEmailVerified: true,
    status: "active",
  });

  const {  refreshToken } = await createAuthSession(updatedUser._id);

  const accessToken = generateAccessToken(updatedUser);

  return {
    accessToken,
    refreshToken,
    user: {
      id: updatedUser._id,
      name: updatedUser.name,
      email: updatedUser.email,
      role: updatedUser.role,
    },
  };
  
};


const resendOTPService = async (userId) => {
  const user = await findUserById(userId);

  if(!user){
    throw new AppError("User not found", 404);
  }

  if(user.isEmailVerified === true){
    throw new AppError("Email is already verified.", 400);
  }

  await acquireOTPResendCooldown(userId);

  try {
    // resend work
    const otp = await createOTPChallenge(userId);
    
    await sendOTPEmail(user.email, otp);
  } catch (error) {
    await releaseOTPResendCooldown(userId);
    throw error;
  }
};


const loginService = async (email, password) => {

  const user = await findUserByEmail(email, true);

  if(!user){
    throw new AppError("Invalid email or password", 401);
  }

  const isPasswordValid = await comparePassword(
    password,
    user.password,
  );

  if(!isPasswordValid){
    throw new AppError("Invalid email or password", 401);
  }

  // Email verification check
  if(user.isEmailVerified === false){
    throw new AppError("Please verify your email before logging in.", 401);
  }

  // Account state 
  if (user.status === "suspended") {
    throw new AppError(
      "Your account has been suspended.",
      403
    );
  }

  if (user.status === "deleted") {
    throw new AppError(
      "Your account is unavailable.",
      403
    );
  }

  if (user.status === "inactive") {
    throw new AppError(
      "Your account is not active.",
      403
    );
  }

  const { refreshToken } = await createAuthSession(user._id);

  const accessToken = generateAccessToken(user);

  return {
    accessToken,
    refreshToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
};


const refreshAuthService = async (refreshToken) => {
  // 1. Validate the existing refresh token.
  const session = await validateRefreshToken(refreshToken);

  // 2. Retrieve the associated user.
  const user = await findUserById(session.userId);

  if (!user) {
    throw new AppError("User account is unavailable.", 401);
  }

  // 3. Check account eligibility before rotating the token.
  if (user.isEmailVerified !== true || user.status !== "active") {
    throw new AppError(
      "User account is not eligible for authentication.",
      403
    );
  }

  // 4. Rotate the refresh token only after eligibility checks.
  const { refreshToken: newRefreshToken } =
    await rotateRefreshToken(refreshToken);

  // 5. Generate a new access token.
  const accessToken = generateAccessToken(user);

  return {
    accessToken,
    refreshToken: newRefreshToken,
  };
};

const logoutService = async (refreshToken) => {
  const session = await validateRefreshToken(refreshToken);

  await revokeAuthSessionFamily(session.tokenFamilyId);
};

const logoutAllService = async (refreshToken) => {
  const session = await validateRefreshToken(refreshToken);

  await revokeAllAuthSessions(session.userId);
};


export { 
  registerService, 
  verifyOTPService, 
  resendOTPService,
  loginService,
  refreshAuthService,
  logoutService,
  logoutAllService,
};