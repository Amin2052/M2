import { describe, expect, it } from "vitest";

import {
  normalizeIpAddress,
  readBearerToken,
  readCookie,
  readCredential,
  SAFE_METHODS,
} from "./request-context.js";
import type { Request } from "express";

describe("readCookie", () => {
  it("reads a named cookie from a multi-cookie header", () => {
    expect(readCookie("theme=dark; bd_staff_session=abc123; lang=en", "bd_staff_session")).toBe(
      "abc123",
    );
  });

  it("decodes percent-encoded values", () => {
    expect(readCookie("a=one%20two", "a")).toBe("one two");
  });

  it("returns null when the cookie is absent or empty", () => {
    expect(readCookie(undefined, "a")).toBeNull();
    expect(readCookie("b=1", "a")).toBeNull();
    expect(readCookie("a=", "a")).toBeNull();
    expect(readCookie("a=%E0%A4%A", "a")).toBeNull();
  });

  it("does not match a cookie whose name merely ends with the target", () => {
    expect(readCookie("not_a=1", "a")).toBeNull();
  });
});

describe("readBearerToken", () => {
  it("accepts any casing of the scheme", () => {
    expect(readBearerToken("Bearer token-value")).toBe("token-value");
    expect(readBearerToken("bearer token-value")).toBe("token-value");
  });

  it("rejects other schemes and empty values", () => {
    expect(readBearerToken("Basic abc")).toBeNull();
    expect(readBearerToken("Bearer")).toBeNull();
    expect(readBearerToken(undefined)).toBeNull();
  });
});

describe("normalizeIpAddress", () => {
  it("keeps valid IPv4 and IPv6 values", () => {
    expect(normalizeIpAddress("203.0.113.7")).toBe("203.0.113.7");
    expect(normalizeIpAddress("::ffff:127.0.0.1")).toBe("::ffff:127.0.0.1");
  });

  it("returns null for anything that is not an IP address", () => {
    expect(normalizeIpAddress("unknown")).toBeNull();
    expect(normalizeIpAddress("203.0.113.7:443")).toBeNull();
    expect(normalizeIpAddress(undefined)).toBeNull();
  });
});

describe("readCredential", () => {
  const requestWith = (headers: Record<string, string>): Request => ({ headers }) as Request;

  it("prefers the session cookie", () => {
    expect(
      readCredential(
        requestWith({ cookie: "s=cookie-token", authorization: "Bearer header-token" }),
        "s",
      ),
    ).toEqual({ token: "cookie-token", source: "cookie" });
  });

  it("falls back to the bearer header", () => {
    expect(readCredential(requestWith({ authorization: "Bearer header-token" }), "s")).toEqual({
      token: "header-token",
      source: "header",
    });
  });

  it("reports no credential when neither is present", () => {
    expect(readCredential(requestWith({}), "s")).toEqual({ token: null, source: "none" });
  });
});

describe("SAFE_METHODS", () => {
  it("treats only read-only verbs as safe", () => {
    expect([...SAFE_METHODS].sort()).toEqual(["GET", "HEAD", "OPTIONS"]);
  });
});
