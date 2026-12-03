import { z } from "zod";

/** Shared input validation. Server-side validation is authoritative (workplan section 7). */

export const bdLocalMobilePattern = /^01[3-9]\d{8}$/;
export const bdE164MobilePattern = /^\+8801[3-9]\d{8}$/;

/**
 * Normalizes a Bangladesh mobile number to E.164 (`+8801XXXXXXXXX`).
 * Accepts local `01XXXXXXXXX`, `8801XXXXXXXXX` and already-normalized input.
 * Returns `null` when the number cannot be a Bangladesh mobile number.
 */
export function normalizeBangladeshPhone(input: string): string | null {
  const compact = input.replace(/[\s\-()]/g, "");
  if (bdLocalMobilePattern.test(compact)) {
    return `+880${compact.slice(1)}`;
  }
  if (bdE164MobilePattern.test(compact)) {
    return compact;
  }
  if (/^8801[3-9]\d{8}$/.test(compact)) {
    return `+${compact}`;
  }
  return null;
}

export const bdPhoneSchema = z
  .string()
  .trim()
  .min(1, "Phone number is required")
  .max(20, "Phone number is too long")
  .transform((value) => normalizeBangladeshPhone(value))
  .refine((value): value is string => value !== null, {
    message: "Enter a valid Bangladesh mobile number, for example 01712345678",
  });

export const localeSchema = z.enum(["en", "bn"]);
export type SupportedLocale = z.infer<typeof localeSchema>;

export const quantitySchema = z.number().int().min(1).max(99);

/** Money is always an integer amount of minor units (poisha) on the wire. */
export const moneyMinorUnitsSchema = z.number().int().min(0);

export const cursorPaginationSchema = z.object({
  cursor: z.string().trim().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type CursorPagination = z.infer<typeof cursorPaginationSchema>;

export const orderNumberSchema = z
  .string()
  .trim()
  .regex(/^[A-Z0-9-]{8,32}$/, "Invalid order number");

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit code");

/**
 * Staff sign-in input. The password rule is deliberately absent: rejecting a
 * short password at login would tell an attacker which guesses are close.
 */
export const staffLoginSchema = z.object({
  identifier: z.string().trim().min(3, "Enter your employee ID or email").max(254),
  password: z.string().min(1, "Enter your password").max(256),
});
export type StaffLoginInput = z.infer<typeof staffLoginSchema>;

/**
 * The opaque challenge token issued after the password step. It is checked by
 * length and shape only; the server decides whether it is still valid.
 */
export const twoFactorChallengeTokenSchema = z
  .string()
  .trim()
  .min(20, "Invalid verification step")
  .max(200, "Invalid verification step");

/** A six-digit authenticator code or a formatted recovery code. */
export const twoFactorCodeSchema = z
  .string()
  .trim()
  .min(6, "Enter the 6-digit code")
  .max(32, "Enter the 6-digit code");

export const twoFactorStartSchema = z.object({
  challengeToken: twoFactorChallengeTokenSchema,
});

export const twoFactorVerifySchema = z.object({
  challengeToken: twoFactorChallengeTokenSchema,
  code: twoFactorCodeSchema,
});
export type TwoFactorVerifyInput = z.infer<typeof twoFactorVerifySchema>;

export const twoFactorDisableSchema = z.object({
  password: z.string().min(1, "Enter your password").max(256),
  code: twoFactorCodeSchema,
});

/** Applied when a staff password is created or reset. */
export const staffPasswordSchema = z
  .string()
  .min(12, "Use at least 12 characters")
  .max(256, "Use at most 256 characters");

/** Cursor-paginated audit trail query. */
export const auditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().trim().max(200).optional(),
  action: z.string().trim().max(120).optional(),
  entityType: z.string().trim().max(60).optional(),
  entityId: z.string().trim().max(120).optional(),
  actorId: z.string().uuid().optional(),
});
export type AuditQueryInput = z.infer<typeof auditQuerySchema>;

/**
 * Password reset request. The identifier is only shape-checked: the endpoint
 * answers identically whether or not the account exists.
 */
export const passwordResetRequestSchema = z.object({
  identifier: z.string().trim().min(3, "Enter your employee ID or email").max(254),
});
export type PasswordResetRequestInput = z.infer<typeof passwordResetRequestSchema>;

export const passwordResetConfirmSchema = z.object({
  token: z.string().trim().min(20, "This reset link is not valid").max(200),
  password: staffPasswordSchema,
});
export type PasswordResetConfirmInput = z.infer<typeof passwordResetConfirmSchema>;
