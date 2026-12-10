import express from 'express';
import { 
  verifyOTPController, 
  registerController, 
  resendOTPController,
  loginController,
  refreshController,
  logoutController,
  logoutAllController,
} from '../controllers/auth.controller.js';
import rateLimiter from "../middlewares/rateLimiter.js";

const router = express.Router();

// General authentication endpoints
const authLimiter = rateLimiter({
  windowSeconds: 60,
  maxRequests: 10, 
  keyPrefix: "auth",
  failureMode: "closed",
});

// OTP resend endpoint
const otpResendLimiter = rateLimiter({
  windowSeconds: 60,
  maxRequests: 3,
  keyPrefix: "otp-resend",
  failureMode: "closed",
});

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Register a new user
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - email
 *               - password
 *             properties:
 *               name:
 *                 type: string
 *                 example: "Test User"
 *               email:
 *                 type: string
 *                 format: email
 *                 example: "test@example.com"
 *               password:
 *                 type: string
 *                 format: password
 *                 example: "TestPassword123"
 *     responses:
 *       201:
 *         description: Registration successful. Verification email sent.
 *       409:
 *         description: Email is already registered
 */
router.post("/register", authLimiter, registerController);


/**
 * @swagger
 * /api/auth/verify-otp:
 *   post:
 *     summary: Verify user email using OTP and log in
 *     description: Verifies the user's email using the OTP and automatically authenticates the user upon successful verification.
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *               - enteredOTP
 *             properties:
 *               userId:
 *                 type: string
 *                 description: ID of the user whose email is being verified
 *                 example: 6a8fc8c264d0d80e34266d9f
 *               enteredOTP:
 *                 type: string
 *                 description: OTP entered by the user
 *                 example: "483921"
 *     responses:
 *       200:
 *         description: Email verified and login successful
 *         headers:
 *           Set-Cookie:
 *             description: HttpOnly refresh token cookie
 *             schema:
 *               type: string
 *               example: refreshToken=token-id.secret; HttpOnly; Path=/api/auth; SameSite=Strict
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Email verified and login successful
 *                 accessToken:
 *                   type: string
 *                   description: Short-lived JWT access token
 *                 user:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: 6a8fc8c264d0d80e34266d9f
 *                     name:
 *                       type: string
 *                       example: Test User
 *                     email:
 *                       type: string
 *                       format: email
 *                       example: test@example.com
 *                     role:
 *                       type: string
 *                       example: user
 *       400:
 *         description: Invalid or expired OTP
 *       500:
 *         description: Internal server error
 */
router.post("/verify-otp", authLimiter, verifyOTPController);


/**
 * @swagger
 * /api/auth/resend-otp:
 *   post:
 *     summary: Resend email verification OTP
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *             properties:
 *               userId:
 *                 type: string
 *                 description: ID of the user requesting a new verification OTP
 *                 example: "6a8fc2c264d0d80e34266d9f"
 *     responses:
 *       200:
 *         description: Verification OTP resent successfully
 *       400:
 *         description: User not eligible for OTP resend
 *       404:
 *         description: User not found
 *       429:
 *         description: OTP resend cooldown is active
 */
router.post("/resend-otp", otpResendLimiter, resendOTPController);

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Login user
 *     description: Authenticate a user using email and password. Returns a short-lived JWT access token and sets a long-lived refresh token in an HttpOnly cookie.
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *                 example: user@example.com
 *               password:
 *                 type: string
 *                 format: password
 *                 example: Password123!
 *     responses:
 *       200:
 *         description: Login successful
 *         headers:
 *           Set-Cookie:
 *             description: HttpOnly refresh token cookie
 *             schema:
 *               type: string
 *               example: refreshToken=token-id.secret; HttpOnly; Path=/api/auth; SameSite=Strict
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Login successful
 *                 accessToken:
 *                   type: string
 *                   description: Short-lived JWT access token
 *                 user:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                       example: 6a8c771a5ce33933e01eeb60
 *                     name:
 *                       type: string
 *                       example: John Doe
 *                     email:
 *                       type: string
 *                       format: email
 *                       example: user@example.com
 *                     role:
 *                       type: string
 *                       example: user
 *       401:
 *         description: Invalid credentials or email not verified
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: fail
 *                 message:
 *                   type: string
 *                   example: Invalid email or password
 *       403:
 *         description: Account is not permitted to log in
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: fail
 *                 message:
 *                   type: string
 *                   example: Your account has been suspended.
 *       500:
 *         description: Internal server error
 */
router.post("/login", authLimiter, loginController);

/**
 * @swagger
 * /api/auth/refresh:
 *   post:
 *     summary: Refresh access token
 *     description: Refresh the user's short-lived access token using the refresh token stored in an HttpOnly cookie. The refresh token is rotated and a new refresh token is set in the cookie.
 *     tags:
 *       - Auth
 *     responses:
 *       200:
 *         description: Access token refreshed successfully
 *         headers:
 *           Set-Cookie:
 *             description: New rotated refresh token stored in an HttpOnly cookie
 *             schema:
 *               type: string
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Token refreshed successfully
 *                 accessToken:
 *                   type: string
 *                   example: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
 *       401:
 *         description: Refresh token is missing, invalid, expired, revoked, or could not be rotated
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: fail
 *                 message:
 *                   type: string
 *                   example: Refresh token is required
 *       403:
 *         description: User account is not eligible for authentication
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: fail
 *                 message:
 *                   type: string
 *                   example: User account is not eligible for authentication.
 *       500:
 *         description: Internal server error
 */
router.post("/refresh", refreshController);

/**
 * @swagger
 * /api/auth/logout:
 *   post:
 *     summary: Logout from current device
 *     description: Logs the user out from the current authentication session by revoking the refresh-token family associated with the refresh token stored in the HttpOnly cookie. The refresh-token cookie is then cleared from the browser.
 *     tags:
 *       - Auth
 *     responses:
 *       200:
 *         description: Logout successful
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Logout successful
 *       401:
 *         description: Refresh token is invalid, expired, or already revoked
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: fail
 *                 message:
 *                   type: string
 *                   example: Refresh token has been revoked
 *       500:
 *         description: Internal server error
 */
router.post("/logout", logoutController);

/**
 * @swagger
 * /api/auth/logout-all:
 *   post:
 *     summary: Logout from all devices
 *     description: Logs the user out from all authentication sessions by revoking all active refresh-token sessions associated with the user. The refresh-token cookie on the current device is also cleared.
 *     tags:
 *       - Auth
 *     responses:
 *       200:
 *         description: User logged out from all devices successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: Logged out from all devices successfully
 *       401:
 *         description: Refresh token is invalid, expired, or already revoked
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: fail
 *                 message:
 *                   type: string
 *                   example: Refresh token has been revoked
 *       500:
 *         description: Internal server error
 */
router.post("/logout-all", logoutAllController);

export default router;