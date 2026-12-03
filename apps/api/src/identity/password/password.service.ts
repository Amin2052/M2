import { Algorithm, hash as argon2Hash, verify as argon2Verify } from "@node-rs/argon2";

export interface Argon2Config {
  /** Memory in KiB. */
  memoryCost: number;
  /** Iterations. */
  timeCost: number;
  parallelism: number;
}

/** OWASP minimum recommendation for Argon2id (19 MiB, 2 iterations, 1 lane). */
export const DEFAULT_ARGON2_CONFIG: Argon2Config = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export interface ParsedArgon2Hash {
  algorithm: string;
  version: number;
  memoryCost: number;
  timeCost: number;
  parallelism: number;
}

/**
 * Parses an Argon2 encoded hash (`$argon2id$v=19$m=19456,t=2,p=1$salt$digest`).
 * Returns null for anything that is not an Argon2 hash.
 */
export function parseArgon2Hash(encoded: string): ParsedArgon2Hash | null {
  const parts = encoded.split("$");
  if (parts.length !== 6) return null;
  const [, algorithm, versionPart, paramsPart] = parts;
  if (!algorithm || !versionPart || !paramsPart) return null;
  if (!algorithm.startsWith("argon2")) return null;

  const version = Number.parseInt(versionPart.replace("v=", ""), 10);
  const params = new Map(
    paramsPart.split(",").map((pair) => {
      const [key = "", value = ""] = pair.split("=");
      return [key, Number.parseInt(value, 10)] as const;
    }),
  );

  const memoryCost = params.get("m");
  const timeCost = params.get("t");
  const parallelism = params.get("p");
  if (!Number.isFinite(version)) return null;
  if (!memoryCost || !timeCost || !parallelism) return null;

  return { algorithm, version, memoryCost, timeCost, parallelism };
}

/**
 * Argon2id password hashing for staff accounts (workplan section 7). Parameters
 * are injectable so unit tests can hash quickly without weakening production
 * defaults.
 */
export class PasswordService {
  private readonly config: Argon2Config;

  constructor(config: Partial<Argon2Config> = {}) {
    this.config = { ...DEFAULT_ARGON2_CONFIG, ...config };
  }

  async hash(password: string): Promise<string> {
    return argon2Hash(password, {
      algorithm: Algorithm.Argon2id,
      memoryCost: this.config.memoryCost,
      timeCost: this.config.timeCost,
      parallelism: this.config.parallelism,
    });
  }

  /** Never throws: a malformed stored hash reads as a failed verification. */
  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await argon2Verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  /** True when the stored hash does not use the currently configured cost. */
  needsRehash(passwordHash: string): boolean {
    const parsed = parseArgon2Hash(passwordHash);
    if (!parsed) return true;
    return (
      parsed.algorithm !== "argon2id" ||
      parsed.memoryCost !== this.config.memoryCost ||
      parsed.timeCost !== this.config.timeCost ||
      parsed.parallelism !== this.config.parallelism
    );
  }
}
