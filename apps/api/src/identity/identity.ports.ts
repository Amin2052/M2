import type {
  SessionRevocationReason,
  EmployeeAuthRecord,
  LoginAttemptInput,
  NewSession,
  SessionRecord,
} from "./identity.types.js";

/**
 * Ports for the identity module. Services depend on these abstract classes,
 * which double as Nest injection tokens; the Prisma implementations live in
 * `identity/prisma/` and unit tests use in-memory fakes.
 */

export abstract class EmployeeRepository {
  abstract findByIdentifier(identifier: string): Promise<EmployeeAuthRecord | null>;
  abstract findById(id: string): Promise<EmployeeAuthRecord | null>;
  abstract updatePasswordHash(id: string, passwordHash: string, at: Date): Promise<void>;
  abstract recordSuccessfulLogin(id: string, at: Date): Promise<void>;
  /**
   * Increments the failure counter atomically and locks the account when the
   * counter reaches `lockAfter`. Returns the resulting lock state.
   */
  abstract recordFailedLogin(
    id: string,
    at: Date,
    lockAfter: number,
    lockoutMinutes: number,
  ): Promise<{ failedLoginCount: number; lockedUntil: Date | null }>;
}

export abstract class SessionRepository {
  abstract create(session: NewSession): Promise<SessionRecord>;
  abstract findByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  abstract touch(id: string, at: Date): Promise<void>;
  abstract revoke(id: string, at: Date, reason: SessionRevocationReason): Promise<void>;
  abstract revokeAllForEmployee(
    employeeId: string,
    at: Date,
    reason: SessionRevocationReason,
  ): Promise<number>;
}

export abstract class LoginAttemptRepository {
  abstract record(attempt: LoginAttemptInput): Promise<void>;
}

export interface Clock {
  now(): Date;
}

export const CLOCK = Symbol("identity:clock");

export interface AuthPolicy {
  sessionTtlMinutes: number;
  maxFailedLogins: number;
  lockoutMinutes: number;
  loginAttemptsPerMinute: number;
}

export const AUTH_POLICY = Symbol("identity:authPolicy");

export const SYSTEM_CLOCK: Clock = {
  now: () => new Date(),
};
