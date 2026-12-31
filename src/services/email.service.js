import nodemailer from "nodemailer";
import emailInfrastructurePromise from "../config/email.js";
import logger from "../utils/logger.js";

const sendOTPEmail = async (email, otp) => {
  try {
    const { transporter, senderEmail, isTestAccount } =
      await emailInfrastructurePromise;

    const info = await transporter.sendMail({
      from: senderEmail,
      to: email,
      subject: "Verify your email",
      text: `
          Hello,

          Your verification code is: ${otp}

          This code will expire in 5 minutes.

          If you did not request this, you can ignore this email.
        
        `,
    });

    // Generate preview URL only for Ethereal test emails
    const previewUrl = isTestAccount
      ? nodemailer.getTestMessageUrl(info)
      : null;

    logger.info(
      {
        messageId: info.messageId,
        response: info.response,
        isTestAccount,
      },
      "OTP email sent successfully"
    );
    if (previewUrl) {
      logger.info({ previewUrl }, "Ethereal email preview available");
    }

    return previewUrl;
  } catch (error) {
    logger.error({ err: error }, "Failed to send OTP email");

    throw error;
  }
};

export default sendOTPEmail;
