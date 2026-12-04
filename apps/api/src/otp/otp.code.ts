import { randomInt } from "node:crypto";

export const OTP_CODE_LENGTH = 6;

/** Uniform six-digit code, zero-padded ("000042" is a real code). */
export function generateOtpCode(): string {
  return String(randomInt(0, 10 ** OTP_CODE_LENGTH)).padStart(OTP_CODE_LENGTH, "0");
}

/** `+8801712345678` -> `+880*******678`: keep the country code and last three digits. */
export function maskPhone(phone: string): string {
  if (phone.length <= 6) return "***";
  return `${phone.slice(0, 4)}${"*".repeat(Math.max(0, phone.length - 7))}${phone.slice(-3)}`;
}
