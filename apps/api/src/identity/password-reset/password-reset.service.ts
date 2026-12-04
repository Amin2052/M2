import { HttpException, HttpStatus, Inject, Injectable, Logger, Optional } from "@nestjs/common";

import { AUDIT_ACTIONS } from "../../audit/audit.types.js";
import { AuditService } from "../../audit/audit.service.js";
import { ENV } from "../../config/env.provider.js";
import type { AppEnv } from "../../config/env.js";
import { NotificationService } from "../../notifications/notification.service.js";
import { NOTIFICATION_TEMPLATES } from "../../notifications/notifications.types.js";
import {
  AUTH_POLICY,
  CLOCK,
  EmployeeRepository,
  PasswordResetTokenRepository,
} from "../identity.ports.js";
import type { AuthPolicy, Clock } from "../identity.ports.js";
import { PasswordService } from "../password/password.service.js";
import { SessionService } from "../session/session.service.js";
import { InMemoryRateLimiter } from "../../common/rate-limit/in-memory-rate-limiter.js";
import { RATE_LIMITER, type RateLimiter } from "../../common/rate-limit/rate-limit.types.js";
import { createOpaqueToken, hashOpaqueToken } from "../tokens/token.service.js";

export interface ResetContext {
  ipAddress: string | null;
  userAgent: string | null;
}

export function resetTokenInvalid(): HttpException {
  return new HttpException(
    {
      code: "RESET_TOKEN_INVALID",
      message: "This reset link is no longer valid. Request a new one.",
    },
    HttpStatus.BAD_REQUEST,
  );
}

/**
 * Password reset for staff.
 *
 * The request step always answers the same way, whether or not the identifier
 * exists, and never tells the caller which. Only a SHA-256 digest of the 256-bit
 * token is stored, exactly one link is live at a time, and completing a reset
 * revokes every existing session.
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger("PasswordResetService");
  private readonly limiter: RateLimiter;

  constructor(
    private readonly employees: EmployeeRepository,
    private readonly tokens: PasswordResetTokenRepository,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
    @Inject(AUTH_POLICY) private readonly policy: AuthPolicy,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ENV) private readonly env: AppEnv,
    @Optional() @Inject(RATE_LIMITER) rateLimiter?: RateLimiter,
  ) {
    this.limiter = rateLimiter ?? new InMemoryRateLimiter(clock);
  }

  /** Always resolves: the caller cannot learn whether the account exists. */
  async request(identifier: string, context: ResetContext): Promise<void> {
    const now = this.clock.now();
    const allowed = await this.limiter.consume({
      keys: [
        `password-reset:id:${identifier.toLowerCase()}`,
        `password-reset:ip:${context.ipAddress ?? "unknown"}`,
      ],
      limit: this.policy.loginAttemptsPerMinute,
      windowMs: 60_000,
    });
    if (!allowed) {
      this.logger.warn("Password reset request throttled");
      return;
    }

    const employee = await this.employees.findByIdentifier(identifier);
    if (!employee || employee.status !== "ACTIVE") {
      return;
    }

    await this.tokens.invalidateForEmployee(employee.id, now);

    const token = createOpaqueToken();
    const expiresAt = new Date(now.getTime() + this.env.STAFF_PASSWORD_RESET_MINUTES * 60_000);

    await this.tokens.create({
      employeeId: employee.id,
      tokenHash: hashOpaqueToken(token),
      expiresAt,
      requestedIp: context.ipAddress,
      createdAt: now,
    });

    const resetUrl = `${this.env.ADMIN_ORIGIN.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(token)}`;

    await this.notifications.queue({
      channel: "EMAIL",
      recipient: employee.email,
      template: NOTIFICATION_TEMPLATES.staffPasswordReset,
      locale: "en",
      data: {
        resetUrl,
        minutes: String(this.env.STAFF_PASSWORD_RESET_MINUTES),
        employeeCode: employee.employeeCode,
      },
    });

    await this.audit.record({
      actorType: "STAFF",
      actorId: employee.id,
      actorLabel: `${employee.employeeCode} <${employee.email}>`,
      action: AUDIT_ACTIONS.passwordResetRequested,
      entityType: "employee",
      entityId: employee.id,
      summary: "Password reset link requested",
      ipAddress: context.ipAddress,
    });
  }

  async confirm(token: string, password: string, context: ResetContext): Promise<void> {
    const now = this.clock.now();
    const record = await this.tokens.findByTokenHash(hashOpaqueToken(token));

    if (!record || record.usedAt || record.expiresAt.getTime() <= now.getTime()) {
      throw resetTokenInvalid();
    }

    const employee = await this.employees.findById(record.employeeId);
    if (!employee || employee.status !== "ACTIVE") {
      throw resetTokenInvalid();
    }

    const passwordHash = await this.passwords.hash(password);

    await this.employees.updatePasswordHash(employee.id, passwordHash, now);
    await this.tokens.markUsed(record.id, now);
    await this.tokens.invalidateForEmployee(employee.id, now);

    const revoked = await this.sessions.revokeAllForEmployee(employee.id, "PASSWORD_CHANGE");

    await this.notifications.queue({
      channel: "EMAIL",
      recipient: employee.email,
      template: NOTIFICATION_TEMPLATES.staffPasswordChanged,
      locale: "en",
      data: { employeeCode: employee.employeeCode, changedAt: now.toISOString() },
    });

    await this.audit.record({
      actorType: "STAFF",
      actorId: employee.id,
      actorLabel: `${employee.employeeCode} <${employee.email}>`,
      action: AUDIT_ACTIONS.passwordResetCompleted,
      entityType: "employee",
      entityId: employee.id,
      summary: "Password reset completed",
      metadata: { revokedSessions: revoked },
      ipAddress: context.ipAddress,
    });
  }
}
