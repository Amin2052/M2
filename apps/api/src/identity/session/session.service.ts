import { Inject, Injectable } from "@nestjs/common";

import { authenticationRequired, sessionExpired } from "../auth.errors.js";
import { AUTH_POLICY, CLOCK, EmployeeRepository, SessionRepository } from "../identity.ports.js";
import type { AuthPolicy, Clock } from "../identity.ports.js";
import {
  type AuthenticatedStaff,
  type EmployeeAuthRecord,
  type SessionRevocationReason,
  toStaffActor,
} from "../identity.types.js";
import { createOpaqueToken, hashOpaqueToken, MAX_TOKEN_LENGTH } from "../tokens/token.service.js";

export interface SessionContext {
  ipAddress: string | null;
  userAgent: string | null;
}

/** Sessions are touched at most once a minute to avoid a write per request. */
const SESSION_TOUCH_INTERVAL_MS = 60_000;
const MAX_USER_AGENT_LENGTH = 512;

/**
 * Owns the lifecycle of staff sessions: issuing, resolving, revoking. Both the
 * password sign-in path and the second-factor path end here, so token handling
 * and revocation rules exist in exactly one place.
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly employees: EmployeeRepository,
    @Inject(AUTH_POLICY) private readonly policy: AuthPolicy,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Issues a fresh opaque token for an employee who has satisfied every factor. */
  async open(employee: EmployeeAuthRecord, context: SessionContext): Promise<AuthenticatedStaff> {
    const now = this.clock.now();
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

    return {
      actor: toStaffActor(employee, session.id),
      token,
      expiresAt,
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
  async revokeCurrent(token: string | null | undefined): Promise<void> {
    if (!token || token.length > MAX_TOKEN_LENGTH) return;
    const session = await this.sessions.findByTokenHash(hashOpaqueToken(token));
    if (!session || session.revokedAt) return;
    await this.sessions.revoke(session.id, this.clock.now(), "LOGOUT");
  }

  /**
   * Revokes every session for an employee. Call after a password change, a role
   * change or a second-factor change so stale sessions cannot outlive it.
   */
  async revokeAllForEmployee(employeeId: string, reason: SessionRevocationReason): Promise<number> {
    return this.sessions.revokeAllForEmployee(employeeId, this.clock.now(), reason);
  }
}
