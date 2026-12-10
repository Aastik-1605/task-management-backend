import { 
  verifyOTPService, 
  registerService, 
  resendOTPService, 
  loginService,
  refreshAuthService,
  logoutService,
  logoutAllService,
} from "../services/auth.service.js";

import { 
  setRefreshTokenCookie, 
  clearRefreshTokenCookie 
} from "../utils/authCookie.js";

import AppError from "../utils/AppError.js";


const registerController = async (req, res) => {
  const { name, email, password } = req.body;
  const result = await registerService({ name, email, password });

  return res.status(201).json({
    message: "Registration successful. Please verify your email.",
    userId: result.userId,
  });

};


const verifyOTPController =  async (req, res) => {
  const { userId, enteredOTP } = req.body;
  const result = await verifyOTPService( userId, enteredOTP );

  setRefreshTokenCookie(res, result.refreshToken);

  return res.status(200).json({
    message: "Email verified and login successful",
    accessToken: result.accessToken,
    user: result.user,
  });

};


const resendOTPController = async (req, res) => {
  const { userId } = req.body;

  await resendOTPService(userId);

  return res.status(200).json({
    message: "A new verification OTP has been sent.",
  });
}; 


const loginController = async (req, res) => {
  const { email, password } = req.body;

  const result = await loginService(email, password);

  setRefreshTokenCookie(res, result.refreshToken);

  return res.status(200).json({
    message: "Login successful",
    accessToken: result.accessToken,
    user: result.user,
  });
};


const refreshController = async (req, res) => {
  const refreshToken = req.cookies.refreshToken;

  if(!refreshToken){
    throw new AppError("Refresh token is required", 401);
  }

  const result = await refreshAuthService(refreshToken);

  setRefreshTokenCookie(res, result.refreshToken);

  return res.status(200).json({
    message: "Token refreshed successfully",
    accessToken: result.accessToken,
  });

};


const logoutController = async (req, res) => {
  const refreshToken = req.cookies.refreshToken;

  if(refreshToken){
    await logoutService(refreshToken);
  }

  clearRefreshTokenCookie(res);

  return res.status(200).json({
    message: "Logout successful",
  })
};


const logoutAllController = async (req, res) => {
  const refreshToken = req.cookies.refreshToken;

  if(refreshToken){
    await logoutAllService(refreshToken);
  }

  clearRefreshTokenCookie(res);

  return res.status(200).json({
    message: "Logged out from all devices successfully",
  });
};



export  { 
  verifyOTPController, 
  registerController, 
  resendOTPController,
  loginController,
  refreshController, 
  logoutController,
  logoutAllController,
};