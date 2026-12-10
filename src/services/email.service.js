import nodemailer from "nodemailer";
import emailInfrastructurePromise from "../config/email.js";
import logger from "../utils/logger.js";

const sendOTPEmail = async (email, otp) => {
 try {
   const { transporter, senderEmail } = await emailInfrastructurePromise;
   const info = await transporter.sendMail(
      {
        from: senderEmail,
        to: email,
        subject: "Verify your email",
        text: 
        `
          Hello,

          Your verification code is: ${otp}

          This code will expire in 5 minutes.

          If you did not request this, you can ignore this email.
        
        `,
      }
    );

    const previewUrl = nodemailer.getTestMessageUrl(info);

    logger.info(
      { email, previewUrl },
      "OTP email sent successfully"
    );

    return previewUrl;

 } catch (error) {
    logger.error(
      { err: error, email },
      "Failed to send OTP email"
    );

    throw error;
 }

};

export default sendOTPEmail;