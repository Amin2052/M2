import { describe, expect, it } from "vitest";

import {
  bdPhoneSchema,
  cursorPaginationSchema,
  normalizeBangladeshPhone,
  orderNumberSchema,
  quantitySchema,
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
