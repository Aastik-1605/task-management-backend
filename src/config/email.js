import nodemailer from "nodemailer";
import env from "../config/env.js";

const createEmailTransporter = async () => {

  // Production: Use configured SMTP provider
  if(env.NODE_ENV === 'production'){
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASSWORD,
      },
    });

    return {
      transporter,
      senderEmail: `"Task Management System" <${env.EMAIL_FROM}>`,
      isTestAccount: false,
    };
  }

  // Development: Create an Ethereal test account
  const testAccount = await nodemailer.createTestAccount();

  // Create a transporter using the test account
  const transporter = nodemailer.createTransport({
    host: testAccount.smtp.host,
    port: testAccount.smtp.port,
    secure: testAccount.smtp.secure,
    auth: {
      user: testAccount.user,
      pass: testAccount.pass,
    },
  });

  const senderEmail = testAccount.user;

  return {
    transporter,
    senderEmail,
    isTestAccount: true,
  };
};


const emailInfrastructurePromise = createEmailTransporter();

export default emailInfrastructurePromise;