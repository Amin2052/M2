import { describe, expect, it } from "vitest";
import { TOTP, Secret } from "otpauth";

import { createTotpEnrolment, verifyTotpCode } from "./totp.js";

/** RFC 4226/6238 test secret: ASCII "12345678901234567890" in base32. */
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

const atSeconds = (seconds: number): Date => new Date(seconds * 1000);

function codeFor(secretBase32: string, at: Date): string {
  return new TOTP({
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  }).generate({ timestamp: at.getTime() });
}

describe("createTotpEnrolment", () => {
  it("creates a 160-bit secret and a scannable otpauth URI", () => {
    const enrolment = createTotpEnrolment("BD Commerce", "EMP-1001");

    expect(enrolment.secretBase32).toMatch(/^[A-Z2-7]+$/);
    expect(Secret.fromBase32(enrolment.secretBase32).bytes).toHaveLength(20);
    expect(enrolment.digits).toBe(6);
    expect(enrolment.period).toBe(30);
    expect(enrolment.otpauthUrl.startsWith("otpauth://totp/")).toBe(true);
    expect(enrolment.otpauthUrl).toContain("issuer=BD%20Commerce");
    expect(enrolment.otpauthUrl).toContain(`secret=${enrolment.secretBase32}`);
  });

  it("never repeats a secret", () => {
    const secrets = new Set(
      Array.from({ length: 20 }, () => createTotpEnrolment("BD Commerce", "EMP-1").secretBase32),
    );
    expect(secrets.size).toBe(20);
  });
});

describe("verifyTotpCode", () => {
  it("accepts the RFC 6238 vector at T=59", () => {
    const result = verifyTotpCode({ secretBase32: RFC_SECRET, code: "287082", at: atSeconds(59) });

    expect(result).toEqual({ valid: true, step: 1 });
  });

  it("accepts the RFC 6238 vector at T=1111111109", () => {
    const result = verifyTotpCode({
      secretBase32: RFC_SECRET,
      code: "081804",
      at: atSeconds(1_111_111_109),
    });

    expect(result.valid).toBe(true);
    expect(result.step).toBe(Math.floor(1_111_111_109 / 30));
  });

  it("round-trips a freshly generated code", () => {
    const enrolment = createTotpEnrolment("BD Commerce", "EMP-1001");
    const now = new Date("2026-12-03T09:00:00.000Z");

    const result = verifyTotpCode({
      secretBase32: enrolment.secretBase32,
      code: codeFor(enrolment.secretBase32, now),
      at: now,
    });

    expect(result.valid).toBe(true);
    expect(result.step).toBe(Math.floor(now.getTime() / 30_000));
  });

  it("tolerates one step of clock skew in either direction", () => {
    const enrolment = createTotpEnrolment("BD Commerce", "EMP-1001");
    const now = new Date("2026-12-03T09:00:00.000Z");
    const previousStepCode = codeFor(enrolment.secretBase32, new Date(now.getTime() - 30_000));
    const nextStepCode = codeFor(enrolment.secretBase32, new Date(now.getTime() + 30_000));

    expect(
      verifyTotpCode({ secretBase32: enrolment.secretBase32, code: previousStepCode, at: now })
        .valid,
    ).toBe(true);
    expect(
      verifyTotpCode({ secretBase32: enrolment.secretBase32, code: nextStepCode, at: now }).valid,
    ).toBe(true);
  });

  it("rejects a code from outside the window", () => {
    const enrolment = createTotpEnrolment("BD Commerce", "EMP-1001");
    const now = new Date("2026-12-03T09:00:00.000Z");
    const staleCode = codeFor(enrolment.secretBase32, new Date(now.getTime() - 120_000));

    expect(
      verifyTotpCode({ secretBase32: enrolment.secretBase32, code: staleCode, at: now }),
    ).toEqual({ valid: false, step: null });
  });

  it("rejects a replayed code once its step has been used", () => {
    const result = verifyTotpCode({
      secretBase32: RFC_SECRET,
      code: "287082",
      at: atSeconds(59),
    });
    expect(result.valid).toBe(true);

    expect(
      verifyTotpCode({
        secretBase32: RFC_SECRET,
        code: "287082",
        at: atSeconds(59),
        afterStep: result.step,
      }),
    ).toEqual({ valid: false, step: null });

    expect(
      verifyTotpCode({
        secretBase32: RFC_SECRET,
        code: "287082",
        at: atSeconds(59),
        afterStep: 0,
      }).valid,
    ).toBe(true);
  });

  it("rejects malformed input without throwing", () => {
    expect(
      verifyTotpCode({ secretBase32: RFC_SECRET, code: "12345", at: atSeconds(59) }).valid,
    ).toBe(false);
    expect(
      verifyTotpCode({ secretBase32: RFC_SECRET, code: "abcdef", at: atSeconds(59) }).valid,
    ).toBe(false);
    expect(
      verifyTotpCode({ secretBase32: "not-base32!!", code: "287082", at: atSeconds(59) }).valid,
    ).toBe(false);
  });

  it("ignores separators typed by the user", () => {
    expect(
      verifyTotpCode({ secretBase32: RFC_SECRET, code: "287 082", at: atSeconds(59) }).valid,
    ).toBe(true);
    expect(
      verifyTotpCode({ secretBase32: RFC_SECRET, code: "287-082", at: atSeconds(59) }).valid,
    ).toBe(true);
  });
});
