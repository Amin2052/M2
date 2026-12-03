import { TOTP, Secret } from "otpauth";
import { TWO_FACTOR_DIGITS, TWO_FACTOR_PERIOD_SECONDS } from "@bd/contracts";

/**
 * RFC 6238 TOTP over the well-tested `otpauth` implementation. Codes are
 * SHA-1 / 6 digits / 30 seconds — the profile every authenticator app supports.
 */
export const TOTP_ALGORITHM = "SHA1";
export const TOTP_DIGITS = TWO_FACTOR_DIGITS;
export const TOTP_PERIOD_SECONDS = TWO_FACTOR_PERIOD_SECONDS;
/** One step either side of now, to tolerate clock skew and typing time. */
export const TOTP_WINDOW = 1;

export interface TotpEnrolment {
  secretBase32: string;
  otpauthUrl: string;
  digits: number;
  period: number;
}

/** Creates a fresh 160-bit secret and the `otpauth://` URI for a QR code. */
export function createTotpEnrolment(issuer: string, accountName: string): TotpEnrolment {
  const secret = new Secret({ size: 20 });
  const totp = new TOTP({
    issuer,
    label: accountName,
    algorithm: TOTP_ALGORITHM,
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD_SECONDS,
    secret,
  });

  return {
    secretBase32: secret.base32,
    otpauthUrl: totp.toString(),
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD_SECONDS,
  };
}

export interface TotpVerification {
  valid: boolean;
  /** The time-step that produced the accepted code, for replay protection. */
  step: number | null;
}

export interface VerifyTotpInput {
  secretBase32: string;
  code: string;
  at: Date;
  /** Highest step already accepted for this employee; codes at or below it fail. */
  afterStep?: number | null;
}

/** Constant-time comparison is handled by `otpauth`; this only adds input checks. */
export function verifyTotpCode(input: VerifyTotpInput): TotpVerification {
  const token = input.code.replace(/[\s-]/g, "");
  if (!/^\d{6}$/.test(token)) return { valid: false, step: null };

  try {
    const totp = new TOTP({
      algorithm: TOTP_ALGORITHM,
      digits: TOTP_DIGITS,
      period: TOTP_PERIOD_SECONDS,
      secret: Secret.fromBase32(input.secretBase32),
    });

    const delta = totp.validate({
      token,
      timestamp: input.at.getTime(),
      window: TOTP_WINDOW,
      afterCounter: input.afterStep ?? null,
    });
    if (delta === null) return { valid: false, step: null };

    return { valid: true, step: totp.counter({ timestamp: input.at.getTime() }) + delta };
  } catch {
    // A malformed stored secret must read as "invalid code", never as a crash.
    return { valid: false, step: null };
  }
}
