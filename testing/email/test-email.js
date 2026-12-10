import sendOTPEmail from "../../src/services/email.service.js";

const test = async () => {
  const testEmail = process.env.TEST_EMAIL;

  if (!testEmail) {
    throw new Error(
      "Set TEST_EMAIL in the environment before running this test."
    );
  }

  const previewUrl = await sendOTPEmail(testEmail, "123456");

  console.log("\n--- Email Test ---");
  console.log("Recipient:", testEmail);
  console.log("Preview URL:", previewUrl);
};

test().catch((error) => {
  console.error("\nTEST ERROR:", error);
});
