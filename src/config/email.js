import nodemailer from "nodemailer";

const createEmailTransporter = async () => {

  // Create a test account automatically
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
  };
};


const emailInfrastructurePromise = createEmailTransporter();

export default emailInfrastructurePromise;