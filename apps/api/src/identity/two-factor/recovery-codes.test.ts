import { describe, expect, it } from "vitest";

import {
  RECOVERY_CODE_COUNT,
  RECOVERY_CODE_LENGTH,
  formatRecoveryCode,
  generateRecoveryCodes,
  hashRecoveryCode,
  normalizeRecoveryCode,
} from "./recovery-codes.js";

describe("generateRecoveryCodes", () => {
  it("generates ten distinct formatted codes", () => {
    const codes = generateRecoveryCodes();

    expect(codes).toHaveLength(RECOVERY_CODE_COUNT);
    expect(new Set(codes).size).toBe(RECOVERY_CODE_COUNT);
    for (const code of codes) {
      expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      expect(code.replace(/-/g, "")).toHaveLength(RECOVERY_CODE_LENGTH);
    }
  });

  it("never uses look-alike characters", () => {
    for (const code of generateRecoveryCodes(50)) {
      expect(code).not.toMatch(/[IO01]/);
    }
  });

  it("does not repeat between batches", () => {
    const first = new Set(generateRecoveryCodes());
    const second = generateRecoveryCodes();

    expect(second.some((code) => first.has(code))).toBe(false);
  });
});

describe("normalizeRecoveryCode", () => {
  it("accepts lowercase, spaced and dashed input", () => {
    const [code] = generateRecoveryCodes(1);
    const compact = (code ?? "").replace(/-/g, "");

    expect(normalizeRecoveryCode((code ?? "").toLowerCase())).toBe(code);
    expect(normalizeRecoveryCode(compact)).toBe(code);
    expect(normalizeRecoveryCode(`${compact.slice(0, 4)} ${compact.slice(4)}`)).toBe(code);
  });

  it("rejects wrong lengths and disallowed characters", () => {
    expect(normalizeRecoveryCode("")).toBeNull();
    expect(normalizeRecoveryCode("ABCD-EFGH")).toBeNull();
    expect(normalizeRecoveryCode("ABCD-EFGH-IJKL-MNOP")).toBeNull(); // contains I, O, 0/1 range
  });
});

describe("hashRecoveryCode", () => {
  it("hashes the normalized form, so formatting does not matter", () => {
    const [code] = generateRecoveryCodes(1);
    const compact = (code ?? "").replace(/-/g, "");
    const digest = hashRecoveryCode(code ?? "");

    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(hashRecoveryCode(compact)).toBe(digest);
    expect(hashRecoveryCode((code ?? "").toLowerCase())).toBe(digest);
    expect(digest).not.toContain(compact);
  });

  it("refuses to hash something that is not a recovery code", () => {
    expect(() => hashRecoveryCode("123456")).toThrow(/Invalid recovery code/);
  });
});

describe("formatRecoveryCode", () => {
  it("groups characters in fours", () => {
    expect(formatRecoveryCode("ABCDEFGHJKLMNPQR")).toBe("ABCD-EFGH-JKLM-NPQR");
  });
});
