import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** 256 bits of entropy — far beyond guessing range for an opaque bearer token. */
export const OPAQUE_TOKEN_BYTES = 32;

/** Longest token we will even hash; anything longer is not ours. */
export const MAX_TOKEN_LENGTH = 512;

export function createOpaqueToken(): string {
  return randomBytes(OPAQUE_TOKEN_BYTES).toString("base64url");
}

/**
 * Only the SHA-256 digest of a session token is stored. SHA-256 (not Argon2) is
 * correct here: the input is 256 bits of uniform randomness, so slow hashing
 * would add latency without adding resistance to guessing.
 */
export function hashOpaqueToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Constant-time comparison for equal-length secrets. */
export function constantTimeEquals(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, "utf8");
  const rightBuffer = Buffer.from(right, "utf8");
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}
