import {
  hashPassword,
  comparePassword,
  hashOTP,
  compareOTP,
} from "../../src/utils/password.js";

const test = async () => {
  console.log("\n--- Password Hashing ---");

  const password = "TestPassword123!";
  const passwordHash = await hashPassword(password);

  console.log("Password:", password);
  console.log("Hash:", passwordHash);
  console.log("Correct password:", await comparePassword(password, passwordHash));
  console.log(
    "Wrong password:",
    await comparePassword("WrongPassword123!", passwordHash)
  );

  console.log("\n--- OTP Hashing ---");

  const otp = "123456";
  const otpHash = await hashOTP(otp);

  console.log("OTP:", otp);
  console.log("Hash:", otpHash);
  console.log("Correct OTP:", await compareOTP(otp, otpHash));
  console.log("Wrong OTP:", await compareOTP("654321", otpHash));
};

test().catch((error) => {
  console.error("TEST ERROR:", error);
});
