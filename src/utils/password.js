import bcrypt from "bcrypt";
import env from "../config/env.js";

const hashValue = async (value) => {
  return await bcrypt.hash(
    String(value),
    env.BCRYPT_SALT_ROUNDS,
  );
};

const compareValue = async (plainValue, hashedValue) => {
  return bcrypt.compare(
    String(plainValue),
    hashedValue,
  );
};

const hashPassword = async (password) => {
  return hashValue(password);
};

const comparePassword = async (plainPassword, hashedPassword) => {
  return compareValue(plainPassword, hashedPassword);
};

const hashOTP = async (otp) => {
  return hashValue(otp);
};

const compareOTP = async (enteredOTP, hashedOTP) => {
  return compareValue(enteredOTP, hashedOTP);
};

export {
  hashPassword,
  comparePassword,
  hashOTP,
  compareOTP,
};