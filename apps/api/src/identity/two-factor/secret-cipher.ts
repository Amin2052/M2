import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Authenticated encryption for secrets that must be readable again — today the
 * TOTP shared secret (workplan section 7: credentials are never stored in
 * plaintext). AES-256-GCM detects tampering because the tag is verified before
 * any plaintext is returned.
 */
const KEY_BYTES = 32;
const IV_BYTES = 12;
const ALGORITHM = "aes-256-gcm";
const VERSION = "v1";

export class SecretCipher {
  private readonly key: Buffer;

  constructor(key: Buffer) {
    if (key.length !== KEY_BYTES) {
      throw new Error(`Encryption key must be exactly ${KEY_BYTES} bytes`);
    }
    this.key = key;
  }

  /**
   * Builds a cipher from a base64 key, or returns null when the key is absent so
   * the caller can disable the feature instead of inventing a default key.
   */
  static fromBase64Key(value: string | undefined | null): SecretCipher | null {
    if (!value) return null;
    const key = Buffer.from(value, "base64");
    if (key.length !== KEY_BYTES) {
      throw new Error(
        `APP_ENCRYPTION_KEY must be base64 of ${KEY_BYTES} bytes (got ${key.length} bytes)`,
      );
    }
    return new SecretCipher(key);
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();

    return [
      VERSION,
      iv.toString("base64url"),
      tag.toString("base64url"),
      ciphertext.toString("base64url"),
    ].join(".");
  }

  /** Throws when the value is malformed or has been tampered with. */
  decrypt(payload: string): string {
    const parts = payload.split(".");
    if (parts.length !== 4) throw new Error("Malformed encrypted value");
    const [version, ivPart, tagPart, dataPart] = parts;
    if (version !== VERSION || !ivPart || !tagPart || !dataPart) {
      throw new Error("Unsupported encrypted value");
    }

    const decipher = createDecipheriv(ALGORITHM, this.key, Buffer.from(ivPart, "base64url"));
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));

    return Buffer.concat([
      decipher.update(Buffer.from(dataPart, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  }
}
