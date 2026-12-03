import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";

import { SecretCipher } from "./secret-cipher.js";

const KEY = randomBytes(32).toString("base64");

describe("SecretCipher", () => {
  it("round-trips a secret", () => {
    const cipher = SecretCipher.fromBase64Key(KEY);
    expect(cipher).not.toBeNull();

    const payload = cipher?.encrypt("JBSWY3DPEHPK3PXP") ?? "";
    expect(payload.startsWith("v1.")).toBe(true);
    expect(payload).not.toContain("JBSWY3DPEHPK3PXP");
    expect(cipher?.decrypt(payload)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("produces a different ciphertext each time", () => {
    const cipher = SecretCipher.fromBase64Key(KEY);
    const first = cipher?.encrypt("same-secret") ?? "";
    const second = cipher?.encrypt("same-secret") ?? "";

    expect(first).not.toBe(second);
  });

  it("rejects a tampered ciphertext", () => {
    const cipher = SecretCipher.fromBase64Key(KEY);
    const payload = cipher?.encrypt("do-not-tamper") ?? "";
    const parts = payload.split(".");
    const body = parts[3] ?? "";
    const flipped = body.startsWith("A") ? "B" + body.slice(1) : "A" + body.slice(1);

    expect(() => cipher?.decrypt([parts[0], parts[1], parts[2], flipped].join("."))).toThrow();
  });

  it("rejects a value encrypted with a different key", () => {
    const writer = SecretCipher.fromBase64Key(KEY);
    const reader = SecretCipher.fromBase64Key(randomBytes(32).toString("base64"));
    const payload = writer?.encrypt("cross-key") ?? "";

    expect(() => reader?.decrypt(payload)).toThrow();
  });

  it("rejects malformed payloads and unsupported versions", () => {
    const cipher = SecretCipher.fromBase64Key(KEY);

    expect(() => cipher?.decrypt("nonsense")).toThrow();
    expect(() => cipher?.decrypt("v2.a.b.c")).toThrow();
  });

  it("returns null when no key is configured", () => {
    expect(SecretCipher.fromBase64Key(undefined)).toBeNull();
    expect(SecretCipher.fromBase64Key("")).toBeNull();
  });

  it("rejects a key of the wrong length", () => {
    expect(() => SecretCipher.fromBase64Key(randomBytes(16).toString("base64"))).toThrow(
      /32 bytes/,
    );
  });
});
