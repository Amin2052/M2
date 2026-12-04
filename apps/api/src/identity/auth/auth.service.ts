import { Inject, Injectable, Optional } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { requiresTwoFactor } from "@bd/contracts";

import { AUDIT_ACTIONS } from "../../audit/audit.types.js";
import { AuditService } from "../../audit/audit.service.js";
import { InMemoryRateLimiter } from "../../common/rate-limit/in-memory-rate-limiter.js";
import { RATE_LIMITER, type RateLimiter } from "../../common/rate-limit/rate-limit.types.js";
import { invalidCredentials, tooManyAttempts } from "../auth.errors.js";
import {
  AUTH_POLICY,
  CLOCK,
  EmployeeRepository,
  LoginAttemptRepository,
} from "../identity.ports.js";
import type { AuthPolicy, Clock } from "../identity.ports.js";
import type {
  AuthenticatedStaff,
  EmployeeAuthRecord,
  LoginFailureReason,
  SessionRevocationReason,
} from "../identity.types.js";
import { PasswordService } from "../password/password.service.js";
import { SessionService, type SessionContext } from "../session/session.service.js";

export type LoginContext = SessionContext;

/**
 * Outcome of the password step.
 *
 * `SECOND_FACTOR_REQUIRED` deliberately carries no session: the caller must
 * exchange a challenge token plus a TOTP or recovery code for one, so a stolen
 * password alone never yields an authenticated session.
 */
export type LoginResult =
  | { status: "AUTHENTICATED"; session: AuthenticatedStaff }
  | { status: "SECOND_FACTOR_REQUIRED"; employee: EmployeeAuthRecord };

@Injectable()
export class AuthService {
  private readonly limiter: RateLimiter;
  /** Hashed once so an unknown identifier costs the same as a known one. */
  private readonly timingDecoy: Promise<string>;

  constructor(
    private readonly employees: EmployeeRepository,
    private readonly loginAttempts: LoginAttemptRepository,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    @Inject(AUTH_POLICY) private readonly policy: AuthPolicy,
    @Inject(CLOCK) private readonly clock: Clock,
    @Optional() private readonly audit?: AuditService,
    @Optional() @Inject(RATE_LIMITER) rateLimiter?: RateLimiter,
  ) {
    // Tests and single-instance development keep the local window; the API
    // module supplies the Redis-backed one so every instance shares the limit.
    this.limiter = rateLimiter ?? new InMemoryRateLimiter(clock);
    this.timingDecoy = this.passwords.hash(randomBytes(16).toString("hex"));
  }

  /**
   * Verifies credentials. Every failure answers with the same generic error so
   * the response cannot be used to enumerate accounts.
   */
  async login(
    identifierInput: string,
    password: string,
    context: LoginContext,
  ): Promise<LoginResult> {
    const identifier = identifierInput.trim();
    const now = this.clock.now();
    const normalizedIdentifier = identifier.toLowerCase();
    const ipAddress = context.ipAddress;

    const allowed = await this.limiter.consume({
      keys: [`login:id:${normalizedIdentifier}`, `login:ip:${ipAddress ?? "unknown"}`],
      limit: this.policy.loginAttemptsPerMinute,
      windowMs: 60_000,
    });
    if (!allowed) {
      await this.recordAttempt(null, identifier, "RATE_LIMITED", context, now);
      throw tooManyAttempts();
    }

    const employee = await this.employees.findByIdentifier(identifier);

    if (!employee) {
      await this.passwords.verify(await this.timingDecoy, password);
      await this.recordAttempt(null, identifier, "INVALID_CREDENTIALS", context, now);
      throw invalidCredentials();
    }

    if (employee.status !== "ACTIVE") {
      await this.passwords.verify(await this.timingDecoy, password);
      await this.recordAttempt(employee.id, identifier, "ACCOUNT_SUSPENDED", context, now);
      throw invalidCredentials();
    }

    if (employee.lockedUntil && employee.lockedUntil.getTime() > now.getTime()) {
      await this.passwords.verify(await this.timingDecoy, password);
      await this.recordAttempt(employee.id, identifier, "ACCOUNT_LOCKED", context, now);
      throw invalidCredentials();
    }

    const passwordMatches = await this.passwords.verify(employee.passwordHash, password);
    if (!passwordMatches) {
      const lockState = await this.employees.recordFailedLogin(
        employee.id,
        now,
        this.policy.maxFailedLogins,
        this.policy.lockoutMinutes,
      );
      if (lockState.lockedUntil) {
        await this.audit?.record({
          actorType: "STAFF",
          actorId: employee.id,
          actorLabel: `${employee.employeeCode} <${employee.email}>`,
          action: AUDIT_ACTIONS.lockoutTriggered,
          entityType: "employee",
          entityId: employee.id,
          summary: `Account locked after ${lockState.failedLoginCount} failed attempts`,
          metadata: { lockedUntil: lockState.lockedUntil.toISOString() },
          ipAddress: context.ipAddress,
        });
      }
      await this.recordAttempt(employee.id, identifier, "INVALID_CREDENTIALS", context, now);
      throw invalidCredentials();
    }

    if (this.requiresTwoFactor(employee)) {
      // The password was correct but the account is not signed in yet: no session
      // exists until the second factor is satisfied. The caller turns this into a
      // LOGIN challenge, or an ENROLMENT challenge for a privileged account that
      // has no factor yet, so a stolen password alone never yields a session.
      await this.recordAttempt(employee.id, identifier, "TWO_FACTOR_REQUIRED", context, now);
      return { status: "SECOND_FACTOR_REQUIRED", employee };
    }

    if (this.passwords.needsRehash(employee.passwordHash)) {
      await this.employees.updatePasswordHash(
        employee.id,
        await this.passwords.hash(password),
        now,
      );
    }

    await this.employees.recordSuccessfulLogin(employee.id, now);
    const session = await this.sessions.open(employee, context);
    await this.recordAttempt(employee.id, identifier, null, context, now);

    return { status: "AUTHENTICATED", session };
  }

  authenticate(token: string | null | undefined): Promise<AuthenticatedStaff> {
    return this.sessions.authenticate(token);
  }

  logout(token: string | null | undefined): Promise<void> {
    return this.sessions.revokeCurrent(token);
  }

  revokeAllForEmployee(employeeId: string, reason: SessionRevocationReason): Promise<number> {
    return this.sessions.revokeAllForEmployee(employeeId, reason);
  }

  private requiresTwoFactor(employee: EmployeeAuthRecord): boolean {
    return (
      employee.twoFactorRequired || requiresTwoFactor(employee.isSuperAdmin, employee.permissions)
    );
  }

  private async recordAttempt(
    employeeId: string | null,
    identifier: string,
    failureReason: LoginFailureReason | null,
    context: LoginContext,
    now: Date,
  ): Promise<void> {
    await this.loginAttempts.record({
      employeeId,
      identifier: identifier.toLowerCase(),
      succeeded: failureReason === null,
      failureReason,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent ? context.userAgent.slice(0, 512) : null,
      createdAt: now,
    });

    await this.audit?.record({
      actorType: employeeId ? "STAFF" : "SYSTEM",
      actorId: employeeId,
      actorLabel: identifier,
      action: failureReason === null ? AUDIT_ACTIONS.loginSucceeded : AUDIT_ACTIONS.loginFailed,
      entityType: "employee",
      entityId: employeeId,
      summary:
        failureReason === null
          ? "Password accepted"
          : `Sign-in rejected: ${failureReason.toLowerCase().replaceAll("_", " ")}`,
      metadata: { failureReason: failureReason ?? "NONE" },
      ipAddress: context.ipAddress,
    });
  }
}
