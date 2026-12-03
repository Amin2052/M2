import type {
  SessionRevocationReason,
  EmployeeAuthRecord,
  LoginAttemptInput,
  NewSession,
  SessionRecord,
  NewTwoFactorChallenge,
  RecoveryCodeRecord,
  TwoFactorChallengeRecord,
  TwoFactorMethodRecord,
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

export abstract class TwoFactorRepository {
  abstract findMethod(employeeId: string): Promise<TwoFactorMethodRecord | null>;
  /** Stores a new unconfirmed secret, replacing any previous pending one. */
  abstract savePendingMethod(employeeId: string, secretEncrypted: string): Promise<void>;
  abstract confirmMethod(employeeId: string, at: Date): Promise<void>;
  abstract recordCodeUsed(employeeId: string, step: number | null, at: Date): Promise<void>;
  abstract deleteMethod(employeeId: string): Promise<void>;
  abstract replaceRecoveryCodes(employeeId: string, codeHashes: string[], at: Date): Promise<void>;
  abstract consumeRecoveryCode(employeeId: string, codeHash: string, at: Date): Promise<boolean>;
  abstract listRecoveryCodes(employeeId: string): Promise<RecoveryCodeRecord[]>;
}

export abstract class TwoFactorChallengeRepository {
  abstract create(challenge: NewTwoFactorChallenge): Promise<TwoFactorChallengeRecord>;
  abstract findByTokenHash(tokenHash: string): Promise<TwoFactorChallengeRecord | null>;
  abstract consume(id: string, at: Date): Promise<void>;
  /** Increments the attempt counter and burns the challenge at the limit. */
  abstract registerFailure(
    id: string,
    at: Date,
    maxAttempts: number,
  ): Promise<{ attempts: number; consumed: boolean }>;
}

export abstract class PasswordResetTokenRepository {
  abstract create(input: {
    employeeId: string;
    tokenHash: string;
    expiresAt: Date;
    requestedIp: string | null;
    createdAt: Date;
  }): Promise<void>;
  abstract findByTokenHash(tokenHash: string): Promise<{
    id: string;
    employeeId: string;
    expiresAt: Date;
    usedAt: Date | null;
  } | null>;
  abstract markUsed(id: string, at: Date): Promise<void>;
  /** Invalidates every unused token, so only the newest link works. */
  abstract invalidateForEmployee(employeeId: string, at: Date): Promise<number>;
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
  twoFactorChallengeMinutes: number;
  twoFactorEnrolmentMinutes: number;
  twoFactorMaxAttempts: number;
  twoFactorIssuer: string;
}

export const AUTH_POLICY = Symbol("identity:authPolicy");

/** AES-GCM cipher for the TOTP secret, or null when no key is configured. */
export const SECRET_CIPHER = Symbol("identity:secretCipher");

export const SYSTEM_CLOCK: Clock = {
  now: () => new Date(),
};
