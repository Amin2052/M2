import { describe, expect, it } from "vitest";

import {
  constantTimeEquals,
  createOpaqueToken,
  hashOpaqueToken,
  OPAQUE_TOKEN_BYTES,
} from "./token.service.js";

describe("createOpaqueToken", () => {
  it("returns a URL-safe token with 256 bits of entropy", () => {
    const token = createOpaqueToken();

    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    // base64url of 32 bytes is 43 characters with no padding.
    expect(token.length).toBe(Math.ceil((OPAQUE_TOKEN_BYTES * 4) / 3));
  });

  it("never repeats", () => {
    const tokens = new Set(Array.from({ length: 200 }, () => createOpaqueToken()));
    expect(tokens.size).toBe(200);
  });
});

describe("hashOpaqueToken", () => {
  it("is a stable SHA-256 hex digest", () => {
    const token = "a-fixed-token-value";
    const digest = hashOpaqueToken(token);

    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(hashOpaqueToken(token)).toBe(digest);
  });

  it("does not contain the token, and separates distinct tokens", () => {
    const digest = hashOpaqueToken("another-token-value");

    expect(digest.includes("another-token-value")).toBe(false);
    expect(hashOpaqueToken("another-token-valu3")).not.toBe(digest);
  });
});

describe("constantTimeEquals", () => {
  it("compares equal and unequal values", () => {
    expect(constantTimeEquals("abc123", "abc123")).toBe(true);
    expect(constantTimeEquals("abc123", "abc124")).toBe(false);
    expect(constantTimeEquals("abc", "abcd")).toBe(false);
    expect(constantTimeEquals("", "")).toBe(true);
  });
});
