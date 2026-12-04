/**
 * Distributed rate-limiting port (P2-08, review finding H1).
 *
 * Every public endpoint that can be abused — staff sign-in, password reset,
 * phone OTP issuance — records an attempt against one or more keys. A request
 * is allowed only when *every* key is still under its limit; a blocked request
 * records nothing, so a flood cannot push the window forward for a victim.
 */

export interface RateLimitRequest {
  /** Purpose-qualified buckets, e.g. `login:id:manager@example.com`. */
  keys: readonly string[];
  /** Attempts allowed per key inside the window. */
  limit: number;
  windowMs: number;
}

export interface RateLimiter {
  /** Resolves true when the attempt is allowed and has been recorded. */
  consume(request: RateLimitRequest): Promise<boolean>;
}

export const RATE_LIMITER = Symbol("common:rateLimiter");

/** Minimal clock port, so the in-memory limiter is deterministic in tests. */
export interface RateLimitClock {
  now(): Date;
}
