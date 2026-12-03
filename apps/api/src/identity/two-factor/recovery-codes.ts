import { createHash, randomInt } from "node:crypto";

/**
 * Single-use recovery codes for staff who lose their authenticator.
 *
 * Alphabet excludes look-alike characters (I, O, 0, 1) so a code read from a
 * printout cannot be mistyped into a valid-but-wrong value. Sixteen characters
 * from a 32-symbol alphabet is 80 bits of entropy — far beyond offline guessing
 * for a SHA-256 digest — and the codes are stored only as digests.
 */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const GROUPS = 4;
const GROUP_LENGTH = 4;
export const RECOVERY_CODE_LENGTH = GROUPS * GROUP_LENGTH;
export const RECOVERY_CODE_COUNT = 10;

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const codes = new Set<string>();
  while (codes.size < count) {
    let raw = "";
    for (let index = 0; index < RECOVERY_CODE_LENGTH; index += 1) {
      raw += ALPHABET.charAt(randomInt(ALPHABET.length));
    }
    codes.add(formatRecoveryCode(raw));
  }
  return [...codes];
}

export function formatRecoveryCode(raw: string): string {
  const groups: string[] = [];
  for (let index = 0; index < raw.length; index += GROUP_LENGTH) {
    groups.push(raw.slice(index, index + GROUP_LENGTH));
  }
  return groups.join("-");
}

/** Uppercase, strip separators, and reject anything that cannot be a code. */
export function normalizeRecoveryCode(input: string): string | null {
  const compact = input.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (compact.length !== RECOVERY_CODE_LENGTH) return null;
  for (const character of compact) {
    if (!ALPHABET.includes(character)) return null;
  }
  return formatRecoveryCode(compact);
}

export function hashRecoveryCode(code: string): string {
  const normalized = normalizeRecoveryCode(code);
  if (!normalized) throw new Error("Invalid recovery code");
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}
