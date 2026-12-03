import { Inject, Injectable } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { requiresTwoFactor } from "@bd/contracts";

import {
  authenticationRequired,
  invalidCredentials,
  sessionExpired,
  tooManyAttempts,
  twoFactorEnrollmentRequired,
} from "../auth.errors.js";
import { LoginThrottle } from "./login-throttle.js";
import {
  AUTH_POLICY,
  CLOCK,
  EmployeeRepository,
  LoginAttemptRepository,
  SessionRepository,
} from "../identity.ports.js";
import type { AuthPolicy, Clock } from "../identity.ports.js";
import {
  type AuthenticatedStaff,
  type EmployeeAuthRecord,
  type LoginFailureReason,
  type SessionRevocationReason,
  toStaffActor,
} from "../identity.types.js";
import { PasswordService } from "../password/password.service.js";
import { createOpaqueToken, hashOpaqueToken, MAX_TOKEN_LENGTH } from "../tokens/token.service.js";

export interface LoginContext {
  ipAddress: string | null;
  userAgent: string | null;
}

/** Sessions are touched at most once a minute to avoid a write per request. */
const SESSION_TOUCH_INTERVAL_MS = 60_000;
const MAX_USER_AGENT_LENGTH = 512;

@Injectable()
export class AuthService {
  private readonly throttle: LoginThrottle;
  /** Hashed once so an unknown identifier costs the same as a known one. */
  private readonly timingDecoy: Promise<string>;

  constructor(
    private readonly employees: EmployeeRepository,
    private readonly sessions: SessionRepository,
    private readonly loginAttempts: LoginAttemptRepository,
    private readonly passwords: PasswordService,
    @Inject(AUTH_POLICY) private readonly policy: AuthPolicy,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {
    this.throttle = new LoginThrottle(policy.loginAttemptsPerMinute, clock);
    this.timingDecoy = this.passwords.hash(randomBytes(16).toString("hex"));
  }

  /**
   * Verifies credentials and opens a session. Every failure answers with the
   * same generic error so the response cannot be used to enumerate accounts.
   */
  async login(
    identifierInput: string,
    password: string,
    context: LoginContext,
  ): Promise<AuthenticatedStaff> {
    const identifier = identifierInput.trim();
    const now = this.clock.now();
    const normalizedIdentifier = identifier.toLowerCase();
    const ipAddress = context.ipAddress;

    if (!this.throttle.consume([`id:${normalizedIdentifier}`, `ip:${ipAddress ?? "unknown"}`])) {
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
      await this.employees.recordFailedLogin(
        employee.id,
        now,
        this.policy.maxFailedLogins,
        this.policy.lockoutMinutes,
      );
      await this.recordAttempt(employee.id, identifier, "INVALID_CREDENTIALS", context, now);
      throw invalidCredentials();
    }

    if (this.requiresTwoFactor(employee) && !employee.hasConfirmedTwoFactor) {
      await this.recordAttempt(employee.id, identifier, "TWO_FACTOR_REQUIRED", context, now);
      throw twoFactorEnrollmentRequired();
    }

    if (this.passwords.needsRehash(employee.passwordHash)) {
      await this.employees.updatePasswordHash(
        employee.id,
        await this.passwords.hash(password),
        now,
      );
    }

    await this.employees.recordSuccessfulLogin(employee.id, now);
    const session = await this.createSession(employee, context, now);
    await this.recordAttempt(employee.id, identifier, null, context, now);

    return {
      actor: toStaffActor(employee, session.sessionId),
      token: session.token,
      expiresAt: session.expiresAt,
    };
  }

  /** Resolves a bearer token to an active staff actor, or throws 401. */
  async authenticate(token: string | null | undefined): Promise<AuthenticatedStaff> {
    if (!token || token.length > MAX_TOKEN_LENGTH) throw authenticationRequired();

    const session = await this.sessions.findByTokenHash(hashOpaqueToken(token));
    if (!session) throw authenticationRequired();
    if (session.revokedAt) throw sessionExpired();

    const now = this.clock.now();
    if (session.expiresAt.getTime() <= now.getTime()) throw sessionExpired();

    const employee = await this.employees.findById(session.employeeId);
    if (!employee || employee.status !== "ACTIVE") throw sessionExpired();

    if (now.getTime() - session.lastUsedAt.getTime() >= SESSION_TOUCH_INTERVAL_MS) {
      await this.sessions.touch(session.id, now);
    }

    return {
      actor: toStaffActor(employee, session.id),
      token,
      expiresAt: session.expiresAt,
    };
  }

  /** Revokes the current session. Unknown or already-revoked tokens are a no-op. */
  async logout(token: string | null | undefined): Promise<void> {
    if (!token || token.length > MAX_TOKEN_LENGTH) return;
    const session = await this.sessions.findByTokenHash(hashOpaqueToken(token));
    if (!session || session.revokedAt) return;
    await this.sessions.revoke(session.id, this.clock.now(), "LOGOUT");
  }

  /**
   * Revokes every session for an employee. Call after a password change, a role
   * change or a suspension so stale sessions cannot outlive the change.
   */
  async revokeAllForEmployee(employeeId: string, reason: SessionRevocationReason): Promise<number> {
    return this.sessions.revokeAllForEmployee(employeeId, this.clock.now(), reason);
  }

  private requiresTwoFactor(employee: EmployeeAuthRecord): boolean {
    return (
      employee.twoFactorRequired || requiresTwoFactor(employee.isSuperAdmin, employee.permissions)
    );
  }

  private async createSession(
    employee: EmployeeAuthRecord,
    context: LoginContext,
    now: Date,
  ): Promise<{ token: string; sessionId: string; expiresAt: Date }> {
    const token = createOpaqueToken();
    const expiresAt = new Date(now.getTime() + this.policy.sessionTtlMinutes * 60_000);

    const session = await this.sessions.create({
      employeeId: employee.id,
      tokenHash: hashOpaqueToken(token),
      createdAt: now,
      expiresAt,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent ? context.userAgent.slice(0, MAX_USER_AGENT_LENGTH) : null,
    });

    return { token, sessionId: session.id, expiresAt };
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
      userAgent: context.userAgent ? context.userAgent.slice(0, MAX_USER_AGENT_LENGTH) : null,
      createdAt: now,
    });
  }
}
