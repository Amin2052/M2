import { z } from "zod";

/**
 * Runtime environment validation. The process fails fast on an invalid
 * environment instead of starting with unsafe defaults.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_BASE_PATH: z
    .string()
    .trim()
    .regex(/^\/[a-z0-9/]*$/, "API_BASE_PATH must start with a slash")
    .default("/api/v1"),
  CORS_ALLOWED_ORIGINS: z.string().default("http://localhost:3000,http://localhost:3001"),
  APP_VERSION: z.string().trim().min(1).default("0.1.0"),

  // --- Redis (distributed rate limiting, queue foundation) ---
  /** When unset, rate limits apply per API process instead of per cluster. */
  REDIS_URL: z.string().trim().min(1).optional(),
  REDIS_KEY_PREFIX: z.string().trim().min(1).max(32).default("bd"),

  // --- Staff authentication (Phase 2) ---
  /** Optional here so unit tests and `prisma generate` need no database. */
  DATABASE_URL: z.string().trim().min(1).optional(),
  /** Absolute lifetime of an admin session. */
  STAFF_SESSION_TTL_MINUTES: z.coerce.number().int().min(5).max(10080).default(720),
  /** Failed sign-ins before the account is temporarily locked. */
  STAFF_MAX_FAILED_LOGINS: z.coerce.number().int().min(3).max(20).default(5),
  STAFF_LOCKOUT_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  /** Sign-in attempts allowed per identifier and per IP address per minute. */
  STAFF_LOGIN_ATTEMPTS_PER_MINUTE: z.coerce.number().int().min(1).max(1000).default(10),
  /** Argon2id cost. 19456 KiB / t=2 / p=1 is the OWASP minimum recommendation. */
  STAFF_ARGON2_MEMORY_KIB: z.coerce.number().int().min(8192).max(1048576).default(19456),
  STAFF_ARGON2_TIME_COST: z.coerce.number().int().min(1).max(10).default(2),

  // --- Two-factor authentication (Phase 2) ---
  /** Minimum 32 bytes; generate with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. */
  APP_ENCRYPTION_KEY: z.string().trim().min(32).optional(),
  /** Name shown in the authenticator app next to the employee code. */
  TWO_FACTOR_ISSUER: z.string().trim().min(1).max(64).default("BD Commerce"),
  /** Lifetime of the login challenge issued after a correct password. */
  STAFF_TWO_FACTOR_CHALLENGE_MINUTES: z.coerce.number().int().min(1).max(30).default(5),
  /** Lifetime of the enrolment challenge issued to a privileged account that has no factor yet. */
  STAFF_TWO_FACTOR_ENROLMENT_MINUTES: z.coerce.number().int().min(2).max(60).default(10),
  /** Wrong codes accepted per challenge before it is burned. */
  STAFF_TWO_FACTOR_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),

  // --- Password reset (Phase 2) ---
  /** Public origin of the admin panel, used to build reset links. */
  ADMIN_ORIGIN: z.string().trim().url().default("http://localhost:3001"),
  STAFF_PASSWORD_RESET_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),

  // --- Phone OTP (Phase 2) ---
  OTP_TTL_SECONDS: z.coerce.number().int().min(60).max(1800).default(300),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),
  /** Global daily ceiling on issued codes, to bound the SMS bill. */
  OTP_DAILY_CAP: z.coerce.number().int().min(1).max(100000).default(500),
  OTP_REQUESTS_PER_HOUR: z.coerce.number().int().min(1).max(100).default(5),

  // --- Catalog media (Phase 3) ---
  /**
   * Public base URL of the media bucket/CDN. When unset, media rows carry their
   * storage key and `url` is `null` rather than a made-up host.
   */
  MEDIA_PUBLIC_BASE_URL: z.string().trim().url().optional(),
});

export type AppEnv = z.infer<typeof envSchema> & {
  corsOrigins: string[];
};

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const corsOrigins = parsed.data.CORS_ALLOWED_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  return { ...parsed.data, corsOrigins };
}
