import { describe, expect, it } from "vitest";
import {
  formatBdPhone,
  formatBdt,
  normalizeBdPhone,
  renderNotification,
  smsSegments,
  toLocaleDigits,
} from "@bd/contracts";

import { retryDelaySeconds } from "./notifications.types.js";
import { generateOtpCode, maskPhone } from "../otp/otp.code.js";

describe("renderNotification", () => {
  it("puts the code in the SMS body and nothing else identifying", () => {
    const rendered = renderNotification({
      channel: "SMS",
      template: "otp_code",
      data: { code: "123456", minutes: "5" },
    });

    expect(rendered.subject).toBeNull();
    expect(rendered.body).toContain("123456");
    expect(rendered.body).toContain("5 minutes");
  });

  it("sends the reset link by email with an expiry", () => {
    const rendered = renderNotification({
      channel: "EMAIL",
      template: "staff_password_reset",
      data: { resetUrl: "https://admin.example/reset-password?token=abc", minutes: "30" },
    });

    expect(rendered.subject).toContain("Reset");
    expect(rendered.body).toContain("https://admin.example/reset-password?token=abc");
    expect(rendered.body).toContain("30 minutes");
  });

  it("never claims a body without the employee code placeholder resolved", () => {
    const rendered = renderNotification({
      channel: "EMAIL",
      template: "staff_password_changed",
      data: { employeeCode: "EMP-0007", changedAt: "2026-03-09T10:00:00.000Z" },
    });

    expect(rendered.body).toContain("EMP-0007");
  });
});

describe("smsSegments", () => {
  it("bills at least one segment and rounds up", () => {
    expect(smsSegments("short")).toBe(1);
    expect(smsSegments("x".repeat(161))).toBe(2);
  });
});

describe("retryDelaySeconds", () => {
  it("backs off exponentially and caps at an hour", () => {
    expect(retryDelaySeconds(1)).toBe(30);
    expect(retryDelaySeconds(2)).toBe(60);
    expect(retryDelaySeconds(3)).toBe(120);
    expect(retryDelaySeconds(20)).toBe(3_600);
  });
});

describe("money and locale formatting", () => {
  it("formats poisha as taka", () => {
    const formatted = formatBdt(128_450, "en", { withSymbol: false });
    expect(formatted.replace(/\s/g, "")).toBe("1,284.5");
  });

  it("renders Bangla digits", () => {
    expect(toLocaleDigits("2026", "bn")).toBe("২০২৬");
    expect(toLocaleDigits("2026", "en")).toBe("2026");
  });
});

describe("Bangladeshi phone numbers", () => {
  it("normalises the forms a customer types", () => {
    expect(normalizeBdPhone("01712 345678")).toBe("+8801712345678");
    expect(normalizeBdPhone("+8801712345678")).toBe("+8801712345678");
    expect(normalizeBdPhone("8801712345678")).toBe("+8801712345678");
    expect(normalizeBdPhone("12345")).toBeNull();
  });

  it("displays the local form", () => {
    expect(formatBdPhone("+8801712345678")).toBe("01712-345678");
  });
});

describe("otp helpers", () => {
  it("generates six digits, including leading zeros", () => {
    for (let index = 0; index < 50; index += 1) {
      expect(generateOtpCode()).toMatch(/^\d{6}$/);
    }
  });

  it("masks a phone number for logs and audit rows", () => {
    // 14 characters: `+880`, seven hidden digits, the last three shown.
    expect(maskPhone("+8801712345678")).toBe("+880*******678");
    expect(maskPhone("123")).toBe("***");
  });
});
