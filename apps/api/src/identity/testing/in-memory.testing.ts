import { HttpException } from "@nestjs/common";
import { expect } from "vitest";
import { randomUUID } from "node:crypto";

import {
  EmployeeRepository,
  LoginAttemptRepository,
  SessionRepository,
  TwoFactorChallengeRepository,
  TwoFactorRepository,
  type AuthPolicy,
  type Clock,
} from "../identity.ports.js";
import type {
  EmployeeAuthRecord,
  LoginAttemptInput,
  NewSession,
  NewTwoFactorChallenge,
  RecoveryCodeRecord,
  SessionRecord,
  SessionRevocationReason,
  TwoFactorChallengeRecord,
  TwoFactorMethodRecord,
} from "../identity.types.js";
import { PasswordService } from "../password/password.service.js";

/**
 * In-memory doubles for the identity ports, shared by the service tests. Kept in
 * a `*.testing.ts` file so `tsc` leaves it out of the production build.
 */

export const PASSWORD = "correct-horse-battery-staple";

/** Real Argon2id, with deliberately small parameters so tests stay fast. */
export const PASSWORDS = new PasswordService({ memoryCost: 8192, timeCost: 1, parallelism: 1 });

export class FakeClock implements Clock {
  constructor(public current = new Date("2026-12-03T09:00:00.000Z")) {}

  now(): Date {
    return new Date(this.current);
  }

  advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

export function authPolicy(overrides: Partial<AuthPolicy> = {}): AuthPolicy {
  return {
    sessionTtlMinutes: 60,
    maxFailedLogins: 3,
    lockoutMinutes: 15,
    loginAttemptsPerMinute: 100,
    twoFactorChallengeMinutes: 5,
    twoFactorEnrolmentMinutes: 10,
    twoFactorMaxAttempts: 3,
    twoFactorIssuer: "BD Commerce Test",
    ...overrides,
  };
}

export class InMemoryEmployeeRepository extends EmployeeRepository {
  readonly records = new Map<string, EmployeeAuthRecord>();

  async findByIdentifier(identifier: string): Promise<EmployeeAuthRecord | null> {
    const needle = identifier.toLowerCase();
    for (const record of this.records.values()) {
      if (record.email.toLowerCase() === needle || record.employeeCode.toLowerCase() === needle) {
        return record;
      }
    }
    return null;
  }

  async findById(id: string): Promise<EmployeeAuthRecord | null> {
    return this.records.get(id) ?? null;
  }

  async updatePasswordHash(id: string, passwordHash: string, _at: Date): Promise<void> {
    const record = this.records.get(id);
    if (record) this.records.set(id, { ...record, passwordHash });
  }

  async recordSuccessfulLogin(id: string, _at: Date): Promise<void> {
    const record = this.records.get(id);
    if (record) this.records.set(id, { ...record, failedLoginCount: 0, lockedUntil: null });
  }

  async recordFailedLogin(
    id: string,
    at: Date,
    lockAfter: number,
    lockoutMinutes: number,
  ): Promise<{ failedLoginCount: number; lockedUntil: Date | null }> {
    const record = this.records.get(id);
    if (!record) throw new Error(`Unknown employee ${id}`);

    // Mirrors the repository: an expired lock starts a fresh allowance.
    const lockExpired = record.lockedUntil !== null && record.lockedUntil.getTime() <= at.getTime();
    const failedLoginCount = (lockExpired ? 0 : record.failedLoginCount) + 1;
    const lockedUntil =
      failedLoginCount >= lockAfter ? new Date(at.getTime() + lockoutMinutes * 60_000) : null;

    this.records.set(id, { ...record, failedLoginCount, lockedUntil });
    return { failedLoginCount, lockedUntil };
  }
}

export class InMemorySessionRepository extends SessionRepository {
  readonly records = new Map<string, SessionRecord>();

  async create(session: NewSession): Promise<SessionRecord> {
    const record: SessionRecord = {
      id: randomUUID(),
      employeeId: session.employeeId,
      tokenHash: session.tokenHash,
      createdAt: session.createdAt,
      lastUsedAt: session.createdAt,
      expiresAt: session.expiresAt,
      revokedAt: null,
      revokedReason: null,
    };
    this.records.set(record.id, record);
    return record;
  }

  async findByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    for (const record of this.records.values()) {
      if (record.tokenHash === tokenHash) return record;
    }
    return null;
  }

  async touch(id: string, at: Date): Promise<void> {
    const record = this.records.get(id);
    if (record) this.records.set(id, { ...record, lastUsedAt: at });
  }

  async revoke(id: string, at: Date, reason: SessionRevocationReason): Promise<void> {
    const record = this.records.get(id);
    if (record) this.records.set(id, { ...record, revokedAt: at, revokedReason: reason });
  }

  async revokeAllForEmployee(
    employeeId: string,
    at: Date,
    reason: SessionRevocationReason,
  ): Promise<number> {
    let revoked = 0;
    for (const [id, record] of this.records) {
      if (record.employeeId !== employeeId || record.revokedAt) continue;
      this.records.set(id, { ...record, revokedAt: at, revokedReason: reason });
      revoked += 1;
    }
    return revoked;
  }
}

export class InMemoryLoginAttemptRepository extends LoginAttemptRepository {
  readonly attempts: LoginAttemptInput[] = [];

  async record(attempt: LoginAttemptInput): Promise<void> {
    this.attempts.push(attempt);
  }
}

interface StoredRecoveryCode {
  id: string;
  employeeId: string;
  codeHash: string;
  usedAt: Date | null;
}

export class InMemoryTwoFactorRepository extends TwoFactorRepository {
  readonly methods = new Map<string, TwoFactorMethodRecord>();
  recoveryCodes: StoredRecoveryCode[] = [];

  async findMethod(employeeId: string): Promise<TwoFactorMethodRecord | null> {
    return this.methods.get(employeeId) ?? null;
  }

  async savePendingMethod(employeeId: string, secretEncrypted: string): Promise<void> {
    this.methods.set(employeeId, {
      employeeId,
      secretEncrypted,
      confirmedAt: null,
      lastUsedStep: null,
    });
  }

  async confirmMethod(employeeId: string, at: Date): Promise<void> {
    const method = this.methods.get(employeeId);
    if (method) this.methods.set(employeeId, { ...method, confirmedAt: at });
  }

  async recordCodeUsed(employeeId: string, step: number | null, _at: Date): Promise<void> {
    const method = this.methods.get(employeeId);
    if (method) {
      this.methods.set(employeeId, {
        ...method,
        lastUsedStep: step ?? method.lastUsedStep,
      });
    }
  }

  async deleteMethod(employeeId: string): Promise<void> {
    this.methods.delete(employeeId);
    this.recoveryCodes = this.recoveryCodes.filter((code) => code.employeeId !== employeeId);
  }

  async replaceRecoveryCodes(employeeId: string, codeHashes: string[], _at: Date): Promise<void> {
    this.recoveryCodes = this.recoveryCodes.filter((code) => code.employeeId !== employeeId);
    for (const codeHash of codeHashes) {
      this.recoveryCodes.push({ id: randomUUID(), employeeId, codeHash, usedAt: null });
    }
  }

  async consumeRecoveryCode(employeeId: string, codeHash: string, at: Date): Promise<boolean> {
    const code = this.recoveryCodes.find(
      (candidate) =>
        candidate.employeeId === employeeId &&
        candidate.codeHash === codeHash &&
        candidate.usedAt === null,
    );
    if (!code) return false;
    code.usedAt = at;
    return true;
  }

  async listRecoveryCodes(employeeId: string): Promise<RecoveryCodeRecord[]> {
    return this.recoveryCodes
      .filter((code) => code.employeeId === employeeId)
      .map((code) => ({ id: code.id, employeeId: code.employeeId, usedAt: code.usedAt }));
  }
}

interface StoredChallenge extends TwoFactorChallengeRecord {
  tokenHash: string;
}

export class InMemoryTwoFactorChallengeRepository extends TwoFactorChallengeRepository {
  readonly records = new Map<string, StoredChallenge>();

  async create(challenge: NewTwoFactorChallenge): Promise<TwoFactorChallengeRecord> {
    const record: StoredChallenge = {
      id: randomUUID(),
      employeeId: challenge.employeeId,
      purpose: challenge.purpose,
      tokenHash: challenge.tokenHash,
      attempts: 0,
      expiresAt: challenge.expiresAt,
      consumedAt: null,
    };
    this.records.set(record.id, record);
    return record;
  }

  async findByTokenHash(tokenHash: string): Promise<TwoFactorChallengeRecord | null> {
    for (const record of this.records.values()) {
      if (record.tokenHash === tokenHash) return record;
    }
    return null;
  }

  async consume(id: string, at: Date): Promise<void> {
    const record = this.records.get(id);
    if (record && !record.consumedAt) this.records.set(id, { ...record, consumedAt: at });
  }

  async registerFailure(
    id: string,
    at: Date,
    maxAttempts: number,
  ): Promise<{ attempts: number; consumed: boolean }> {
    const record = this.records.get(id);
    if (!record) throw new Error(`Unknown challenge ${id}`);

    const attempts = record.attempts + 1;
    const consumed = attempts >= maxAttempts;
    this.records.set(id, {
      ...record,
      attempts,
      consumedAt: consumed ? at : record.consumedAt,
    });
    return { attempts, consumed };
  }
}

export async function seedEmployee(
  employees: InMemoryEmployeeRepository,
  overrides: Partial<EmployeeAuthRecord> = {},
): Promise<EmployeeAuthRecord> {
  const record: EmployeeAuthRecord = {
    id: randomUUID(),
    employeeCode: "EMP-1001",
    email: "manager@example.com",
    fullName: "Store Manager",
    passwordHash: await PASSWORDS.hash(PASSWORD),
    roleId: randomUUID(),
    roleName: "Store Manager",
    status: "ACTIVE",
    isSuperAdmin: false,
    twoFactorRequired: false,
    mustChangePassword: false,
    failedLoginCount: 0,
    lockedUntil: null,
    hasConfirmedTwoFactor: false,
    permissions: ["orders.view", "orders.edit"],
    ...overrides,
  };
  employees.records.set(record.id, record);
  return record;
}

export async function expectHttpError(
  promise: Promise<unknown>,
  status: number,
  code: string,
): Promise<void> {
  await expect(promise).rejects.toBeInstanceOf(HttpException);
  await promise.catch((error: HttpException) => {
    expect(error.getStatus()).toBe(status);
    expect(error.getResponse()).toMatchObject({ code });
  });
}
