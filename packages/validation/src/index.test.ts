import { describe, expect, it } from "vitest";

import {
  bdPhoneSchema,
  cursorPaginationSchema,
  normalizeBangladeshPhone,
  orderNumberSchema,
  quantitySchema,
  staffLoginSchema,
  twoFactorVerifySchema,
} from "./index.js";

describe("normalizeBangladeshPhone", () => {
  it("normalizes local numbers to E.164", () => {
    expect(normalizeBangladeshPhone("01712345678")).toBe("+8801712345678");
    expect(normalizeBangladeshPhone("017 1234-5678")).toBe("+8801712345678");
  });

  it("accepts country-coded and E.164 input", () => {
    expect(normalizeBangladeshPhone("+8801712345678")).toBe("+8801712345678");
    expect(normalizeBangladeshPhone("8801712345678")).toBe("+8801712345678");
  });

  it("rejects numbers that cannot be Bangladesh mobiles", () => {
    expect(normalizeBangladeshPhone("01212345678")).toBeNull();
    expect(normalizeBangladeshPhone("0171234567")).toBeNull();
    expect(normalizeBangladeshPhone("+14155552671")).toBeNull();
  });
});

describe("bdPhoneSchema", () => {
  it("returns the normalized value", () => {
    expect(bdPhoneSchema.parse("01912345678")).toBe("+8801912345678");
  });

  it("rejects an empty or invalid value", () => {
    expect(bdPhoneSchema.safeParse("").success).toBe(false);
    expect(bdPhoneSchema.safeParse("not-a-phone").success).toBe(false);
  });
});

describe("other schemas", () => {
  it("bounds quantities", () => {
    expect(quantitySchema.safeParse(0).success).toBe(false);
    expect(quantitySchema.safeParse(1).success).toBe(true);
    expect(quantitySchema.safeParse(100).success).toBe(false);
  });

  it("applies pagination defaults and limits", () => {
    expect(cursorPaginationSchema.parse({})).toEqual({ limit: 20 });
    expect(cursorPaginationSchema.safeParse({ limit: 500 }).success).toBe(false);
  });

  it("rejects malformed order numbers", () => {
    expect(orderNumberSchema.safeParse("123").success).toBe(false);
    expect(orderNumberSchema.safeParse("BD-2026-000123").success).toBe(true);
  });
});

describe("staff authentication schemas", () => {
  it("accepts a trimmed employee identifier and any non-empty password", () => {
    expect(staffLoginSchema.parse({ identifier: "  EMP-1001 ", password: " x " })).toEqual({
      identifier: "EMP-1001",
      password: " x ",
    });
  });

  it("rejects an empty identifier or password", () => {
    expect(staffLoginSchema.safeParse({ identifier: "a", password: "x" }).success).toBe(false);
    expect(staffLoginSchema.safeParse({ identifier: "EMP-1001", password: "" }).success).toBe(
      false,
    );
  });

  it("requires a challenge token and a code for the second step", () => {
    const challengeToken = "a".repeat(43);

    expect(twoFactorVerifySchema.safeParse({ challengeToken, code: "287082" }).success).toBe(true);
    expect(
      twoFactorVerifySchema.safeParse({ challengeToken: "short", code: "287082" }).success,
    ).toBe(false);
    expect(twoFactorVerifySchema.safeParse({ challengeToken, code: "12" }).success).toBe(false);
  });

  it("accepts a formatted recovery code at the second step", () => {
    expect(
      twoFactorVerifySchema.safeParse({
        challengeToken: "b".repeat(43),
        code: "ABCD-EFGH-JKLM-NPQR",
      }).success,
    ).toBe(true);
  });
});
