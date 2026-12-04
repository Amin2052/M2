import { HttpException, HttpStatus, Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { ENV } from "../config/env.provider.js";
import type { AppEnv } from "../config/env.js";
import { normalizeIpAddress } from "../common/request-context.js";
import { AuditService } from "../audit/audit.service.js";
import { AUDIT_ACTIONS } from "../audit/audit.types.js";
import { InMemoryRateLimiter } from "../common/rate-limit/in-memory-rate-limiter.js";
import { RATE_LIMITER, type RateLimiter } from "../common/rate-limit/rate-limit.types.js";
import { PasswordService } from "../identity/password/password.service.js";
import { NotificationService } from "../notifications/notification.service.js";
import { NOTIFICATION_TEMPLATES } from "../notifications/notifications.types.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { generateOtpCode, maskPhone } from "./otp.code.js";

/** Mirrors the `OtpPurpose` enum in the database. */
export const OTP_PURPOSES = [
  "ORDER_LOOKUP",
  "WISHLIST",
  "RETURN_REQUEST",
  "COD_VERIFICATION",
  "STAFF_LOGIN",
] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];

export interface OtpContext {
  ipAddress: string | null;
  deviceId: string | null;
}

export interface IssuedOtp {
  expiresAt: Date;
}

const SYSTEM_CLOCK = { now: (): Date => new Date() };

function otpError(code: string, message: string, status = HttpStatus.BAD_REQUEST): HttpException {
  return new HttpException({ code, message }, status);
}

/**
 * Phone one-time codes for order lookup, wishlist, return requests and COD
 * verification.
 *
 * The code is hashed with Argon2id, not SHA-256: six digits is only a million
 * possibilities, so a fast digest in the database would be reversible offline.
 * Issuing is throttled per phone and per IP, and a global daily cap bounds the
 * SMS bill (workplan section 7).
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger("OtpService");
  private readonly limiter: RateLimiter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
    private readonly passwords: PasswordService,
    @Inject(ENV) private readonly env: AppEnv,
    @Optional() @Inject(RATE_LIMITER) rateLimiter?: RateLimiter,
  ) {
    this.limiter = rateLimiter ?? new InMemoryRateLimiter(SYSTEM_CLOCK);
  }

  async issue(phone: string, purpose: OtpPurpose, context: OtpContext): Promise<IssuedOtp> {
    const allowed = await this.limiter.consume({
      keys: [`otp:phone:${phone}`, `otp:ip:${context.ipAddress ?? "unknown"}`],
      limit: this.env.OTP_REQUESTS_PER_HOUR,
      windowMs: 60 * 60_000,
    });
    if (!allowed) {
      throw otpError(
        "OTP_RATE_LIMITED",
        "Too many codes requested. Try again later.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    await this.assertUnderDailyCap();

    const code = generateOtpCode();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.env.OTP_TTL_SECONDS * 1_000);

    await this.prisma.otpChallenge.create({
      data: {
        phone,
        purpose,
        codeHash: await this.passwords.hash(code),
        maxAttempts: this.env.OTP_MAX_ATTEMPTS,
        expiresAt,
        ipAddress: normalizeIpAddress(context.ipAddress),
        deviceId: context.deviceId,
      },
    });

    await this.notifications.queue({
      channel: "SMS",
      recipient: phone,
      template: NOTIFICATION_TEMPLATES.otpCode,
      locale: "en",
      data: {
        code,
        minutes: String(Math.max(1, Math.round(this.env.OTP_TTL_SECONDS / 60))),
      },
    });

    await this.audit.record({
      actorType: "SYSTEM",
      actorId: null,
      actorLabel: "otp-service",
      action: AUDIT_ACTIONS.otpIssued,
      entityType: "phone",
      entityId: maskPhone(phone),
      summary: `Issued a ${purpose} code`,
      metadata: { purpose },
      ipAddress: context.ipAddress,
    });

    return { expiresAt };
  }

  /** Throws `OTP_INVALID` unless the code is live and correct. Never returns it. */
  async verify(phone: string, purpose: OtpPurpose, code: string): Promise<void> {
    const now = new Date();
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: { phone, purpose, consumedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: "desc" },
    });

    if (!challenge) {
      throw otpError("OTP_INVALID", "That code is not valid or has expired.");
    }

    const matches = await this.passwords.verify(challenge.codeHash, code.trim());

    if (!matches) {
      const attempts = challenge.attempts + 1;
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts, consumedAt: attempts >= challenge.maxAttempts ? now : null },
      });
      await this.audit.record({
        actorType: "SYSTEM",
        actorId: null,
        actorLabel: "otp-service",
        action: AUDIT_ACTIONS.otpFailed,
        entityType: "phone",
        entityId: maskPhone(phone),
        summary: `Rejected a ${purpose} code (attempt ${attempts})`,
        metadata: { purpose, attempts },
      });
      throw otpError("OTP_INVALID", "That code is not valid or has expired.");
    }

    // Consume atomically so a concurrent replay cannot succeed twice.
    const consumed = await this.prisma.otpChallenge.updateMany({
      where: { id: challenge.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (consumed.count === 0) {
      throw otpError("OTP_INVALID", "That code is not valid or has expired.");
    }

    await this.audit.record({
      actorType: "SYSTEM",
      actorId: null,
      actorLabel: "otp-service",
      action: AUDIT_ACTIONS.otpVerified,
      entityType: "phone",
      entityId: maskPhone(phone),
      summary: `Verified a ${purpose} code`,
      metadata: { purpose },
    });
  }

  private async assertUnderDailyCap(): Promise<void> {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);

    const issuedToday = await this.prisma.otpChallenge.count({
      where: { createdAt: { gte: since } },
    });

    if (issuedToday >= this.env.OTP_DAILY_CAP) {
      this.logger.error(
        `OTP daily cap reached (${this.env.OTP_DAILY_CAP}); refusing to issue more codes today.`,
      );
      throw otpError(
        "OTP_DAILY_CAP_REACHED",
        "Verification codes are temporarily unavailable. Please try again tomorrow.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
