import { describe, expect, it } from "vitest";

import { PasswordService, parseArgon2Hash } from "./password.service.js";

const fastConfig = { memoryCost: 8192, timeCost: 1, parallelism: 1 };

describe("PasswordService", () => {
  it("hashes with Argon2id and verifies the original password", async () => {
    const passwords = new PasswordService(fastConfig);
    const hash = await passwords.hash("correct horse battery staple");

    expect(hash.startsWith("$argon2id$")).toBe(true);
    await expect(passwords.verify(hash, "correct horse battery staple")).resolves.toBe(true);
    await expect(passwords.verify(hash, "correct horse battery stapl3")).resolves.toBe(false);
  });

  it("uses a fresh salt for every hash of the same password", async () => {
    const passwords = new PasswordService(fastConfig);
    const [first, second] = await Promise.all([
      passwords.hash("same-password-value"),
      passwords.hash("same-password-value"),
    ]);

    expect(first).not.toBe(second);
  });

  it("never throws on a malformed stored hash", async () => {
    const passwords = new PasswordService(fastConfig);
    await expect(passwords.verify("not-a-hash", "anything")).resolves.toBe(false);
    await expect(passwords.verify("", "")).resolves.toBe(false);
  });

  it("detects a hash that was produced with weaker parameters", async () => {
    const weak = new PasswordService({ memoryCost: 8192, timeCost: 1 });
    const strong = new PasswordService({ memoryCost: 19456, timeCost: 2 });
    const hash = await weak.hash("rehash-me-please");

    expect(weak.needsRehash(hash)).toBe(false);
    expect(strong.needsRehash(hash)).toBe(true);
    expect(strong.needsRehash("garbage")).toBe(true);
  });
});

describe("parseArgon2Hash", () => {
  it("reads the algorithm and cost parameters", async () => {
    const hash = await new PasswordService({ memoryCost: 16384, timeCost: 3, parallelism: 2 }).hash(
      "parse-me",
    );

    expect(parseArgon2Hash(hash)).toMatchObject({
      algorithm: "argon2id",
      memoryCost: 16384,
      timeCost: 3,
      parallelism: 2,
    });
  });

  it("rejects anything that is not an Argon2 encoded hash", () => {
    expect(parseArgon2Hash("$2b$12$abcdefghijklmnopqrstuv")).toBeNull();
    expect(parseArgon2Hash("")).toBeNull();
  });
});
