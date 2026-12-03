import { describe, expect, it } from "vitest";
import { HttpException } from "@nestjs/common";
import { randomUUID } from "node:crypto";

import { AuthService } from "./auth.service.js";
import {
  EmployeeRepository,
  LoginAttemptRepository,
  SessionRepository,
  type AuthPolicy,
  type Clock,
} from "../identity.ports.js";
import type {
  EmployeeAuthRecord,
  LoginAttemptInput,
  NewSession,
  SessionRecord,
  SessionRevocationReason,
} from "../identity.types.js";
import { PasswordService } from "../password/password.service.js";
import { hashOpaqueToken } from "../tokens/token.service.js";

class FakeClock implements Clock {
  constructor(public current = new Date("2026-12-03T09:00:00.000Z")) {}

  now(): Date {
    return new Date(this.current);
  }

  advanceMs(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

class InMemoryEmployeeRepository extends EmployeeRepository {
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
    if (record) {
      this.records.set(id, { ...record, failedLoginCount: 0, lockedUntil: null });
    }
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

class InMemorySessionRepository extends SessionRepository {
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

class InMemoryLoginAttemptRepository extends LoginAttemptRepository {
  readonly attempts: LoginAttemptInput[] = [];

  async record(attempt: LoginAttemptInput): Promise<void> {
    this.attempts.push(attempt);
  }
}

const PASSWORD = "correct-horse-battery-staple";
const PASSWORDS = new PasswordService({ memoryCost: 8192, timeCost: 1, parallelism: 1 });

interface Harness {
  service: AuthService;
  clock: FakeClock;
  employees: InMemoryEmployeeRepository;
  sessions: InMemorySessionRepository;
  attempts: InMemoryLoginAttemptRepository;
  policy: AuthPolicy;
}

function createHarness(policyOverrides: Partial<AuthPolicy> = {}): Harness {
  const clock = new FakeClock();
  const employees = new InMemoryEmployeeRepository();
  const sessions = new InMemorySessionRepository();
  const attempts = new InMemoryLoginAttemptRepository();
  const policy: AuthPolicy = {
    sessionTtlMinutes: 60,
    maxFailedLogins: 3,
    lockoutMinutes: 15,
    loginAttemptsPerMinute: 100,
    ...policyOverrides,
  };

  return {
    service: new AuthService(employees, sessions, attempts, PASSWORDS, policy, clock),
    clock,
    employees,
    sessions,
    attempts,
    policy,
  };
}

async function seedEmployee(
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

async function expectAuthError(
  promise: Promise<unknown>,
  status: number,
  code: string,
): Promise<void> {
  await expect(promise).rejects.toBeInstanceOf(HttpException);
  try {
    await promise;
  } catch (error) {
    const http = error as HttpException;
    expect(http.getStatus()).toBe(status);
    expect(http.getResponse()).toMatchObject({ code });
  }
}

describe("AuthService.login", () => {
  it("opens a session for valid credentials and returns the actor", async () => {
    const { service, employees, sessions } = createHarness();
    const employee = await seedEmployee(employees);

    const result = await service.login("manager@example.com", PASSWORD, {
      ipAddress: "203.0.113.10",
      userAgent: "vitest",
    });

    expect(result.actor.employeeId).toBe(employee.id);
    expect(result.actor.permissions).toEqual(["orders.view", "orders.edit"]);
    expect(result.token.length).toBeGreaterThan(40);
    expect(sessions.records.size).toBe(1);

    const [stored] = [...sessions.records.values()];
    expect(stored?.tokenHash).toBe(hashOpaqueToken(result.token));
    expect(stored?.tokenHash).not.toBe(result.token);
    expect(stored?.expiresAt.getTime()).toBe(result.expiresAt.getTime());
  });

  it("accepts the employee code case-insensitively", async () => {
    const { service, employees } = createHarness();
    await seedEmployee(employees, { employeeCode: "EMP-1001" });

    await expect(
      service.login("emp-1001", PASSWORD, { ipAddress: "203.0.113.11", userAgent: null }),
    ).resolves.toMatchObject({ actor: { employeeCode: "EMP-1001" } });
  });

  it("rejects an unknown identifier with a generic error and records the attempt", async () => {
    const { service, attempts } = createHarness();

    await expectAuthError(
      service.login("nobody@example.com", PASSWORD, { ipAddress: "203.0.113.12", userAgent: null }),
      401,
      "INVALID_CREDENTIALS",
    );

    expect(attempts.attempts).toHaveLength(1);
    expect(attempts.attempts[0]).toMatchObject({
      employeeId: null,
      identifier: "nobody@example.com",
      succeeded: false,
      failureReason: "INVALID_CREDENTIALS",
    });
  });

  it("rejects a wrong password, counts the failure and gives nothing away", async () => {
    const { service, employees, attempts, sessions } = createHarness();
    const employee = await seedEmployee(employees);

    await expectAuthError(
      service.login("EMP-1001", "wrong-password", { ipAddress: "203.0.113.13", userAgent: null }),
      401,
      "INVALID_CREDENTIALS",
    );

    expect(employees.records.get(employee.id)?.failedLoginCount).toBe(1);
    expect(sessions.records.size).toBe(0);
    expect(attempts.attempts[0]).toMatchObject({
      employeeId: employee.id,
      failureReason: "INVALID_CREDENTIALS",
    });
  });

  it("locks the account after the configured failures and unlocks after the window", async () => {
    const { service, employees, clock } = createHarness({ maxFailedLogins: 3, lockoutMinutes: 15 });
    const employee = await seedEmployee(employees);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await expectAuthError(
        service.login("EMP-1001", "wrong-password", { ipAddress: "203.0.113.14", userAgent: null }),
        401,
        "INVALID_CREDENTIALS",
      );
    }

    const locked = employees.records.get(employee.id);
    expect(locked?.failedLoginCount).toBe(3);
    expect(locked?.lockedUntil).toBeInstanceOf(Date);

    // Even the correct password is refused while locked.
    await expectAuthError(
      service.login("EMP-1001", PASSWORD, { ipAddress: "203.0.113.14", userAgent: null }),
      401,
      "INVALID_CREDENTIALS",
    );

    clock.advanceMs(16 * 60_000);

    await expect(
      service.login("EMP-1001", PASSWORD, { ipAddress: "203.0.113.14", userAgent: null }),
    ).resolves.toMatchObject({ actor: { employeeId: employee.id } });
    expect(employees.records.get(employee.id)?.failedLoginCount).toBe(0);
  });

  it("gives a full fresh allowance once a lockout has expired", async () => {
    const { service, employees, clock } = createHarness({ maxFailedLogins: 3, lockoutMinutes: 15 });
    const employee = await seedEmployee(employees);
    const wrongPassword = { ipAddress: "203.0.113.20", userAgent: null };

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await expectAuthError(
        service.login("EMP-1001", "wrong-password", wrongPassword),
        401,
        "INVALID_CREDENTIALS",
      );
    }

    clock.advanceMs(16 * 60_000);

    // One mistake after the window must not immediately re-lock the account.
    await expectAuthError(
      service.login("EMP-1001", "wrong-password", wrongPassword),
      401,
      "INVALID_CREDENTIALS",
    );
    const afterExpiry = employees.records.get(employee.id);
    expect(afterExpiry?.failedLoginCount).toBe(1);
    expect(afterExpiry?.lockedUntil).toBeNull();

    await expect(service.login("EMP-1001", PASSWORD, wrongPassword)).resolves.toMatchObject({
      actor: { employeeId: employee.id },
    });
  });

  it("refuses suspended and disabled accounts with the same generic error", async () => {
    for (const status of ["SUSPENDED", "DISABLED"] as const) {
      const { service, employees } = createHarness();
      await seedEmployee(employees, { status });

      await expectAuthError(
        service.login("EMP-1001", PASSWORD, { ipAddress: "203.0.113.15", userAgent: null }),
        401,
        "INVALID_CREDENTIALS",
      );
    }
  });

  it("enrols 2FA before allowing a privileged account to sign in", async () => {
    const { service, employees, sessions } = createHarness();
    await seedEmployee(employees, { isSuperAdmin: true, permissions: ["settings.edit"] });

    await expectAuthError(
      service.login("EMP-1001", PASSWORD, { ipAddress: "203.0.113.16", userAgent: null }),
      403,
      "TWO_FACTOR_ENROLLMENT_REQUIRED",
    );
    expect(sessions.records.size).toBe(0);

    const privileged = [...employees.records.values()][0];
    if (privileged) {
      employees.records.set(privileged.id, { ...privileged, hasConfirmedTwoFactor: true });
    }

    await expect(
      service.login("EMP-1001", PASSWORD, { ipAddress: "203.0.113.16", userAgent: null }),
    ).resolves.toMatchObject({ actor: { isSuperAdmin: true } });
  });

  it("requires 2FA for a role that holds a sensitive permission", async () => {
    const { service, employees } = createHarness();
    await seedEmployee(employees, { permissions: ["payments.refund"] });

    await expectAuthError(
      service.login("EMP-1001", PASSWORD, { ipAddress: "203.0.113.17", userAgent: null }),
      403,
      "TWO_FACTOR_ENROLLMENT_REQUIRED",
    );
  });

  it("rate limits repeated attempts per IP and per identifier", async () => {
    const { service, employees, clock } = createHarness({ loginAttemptsPerMinute: 2 });
    await seedEmployee(employees);

    const attempt = () =>
      service.login("EMP-1001", "wrong-password", { ipAddress: "203.0.113.18", userAgent: null });

    await expectAuthError(attempt(), 401, "INVALID_CREDENTIALS");
    await expectAuthError(attempt(), 401, "INVALID_CREDENTIALS");
    await expectAuthError(attempt(), 429, "TOO_MANY_ATTEMPTS");

    clock.advanceMs(61_000);
    await expectAuthError(attempt(), 401, "INVALID_CREDENTIALS");
  });

  it("re-hashes a password stored with weaker parameters", async () => {
    const { service, employees } = createHarness();
    const weakHash = await new PasswordService({ memoryCost: 4096, timeCost: 1 }).hash(PASSWORD);
    const employee = await seedEmployee(employees, { passwordHash: weakHash });

    await service.login("EMP-1001", PASSWORD, { ipAddress: "203.0.113.19", userAgent: null });

    const stored = employees.records.get(employee.id)?.passwordHash ?? "";
    expect(stored).not.toBe(weakHash);
    expect(PASSWORDS.needsRehash(stored)).toBe(false);
  });
});

describe("AuthService.authenticate", () => {
  it("resolves a live session to the staff actor", async () => {
    const { service, employees } = createHarness();
    const employee = await seedEmployee(employees);
    const login = await service.login("EMP-1001", PASSWORD, { ipAddress: null, userAgent: null });

    const authenticated = await service.authenticate(login.token);

    expect(authenticated.actor.employeeId).toBe(employee.id);
    expect(authenticated.actor.sessionId).toBe(login.actor.sessionId);
    expect(authenticated.expiresAt.getTime()).toBe(login.expiresAt.getTime());
  });

  it("rejects missing, unknown and over-long tokens", async () => {
    const { service } = createHarness();

    await expectAuthError(service.authenticate(null), 401, "AUTHENTICATION_REQUIRED");
    await expectAuthError(service.authenticate("unknown-token"), 401, "AUTHENTICATION_REQUIRED");
    await expectAuthError(service.authenticate("x".repeat(600)), 401, "AUTHENTICATION_REQUIRED");
  });

  it("rejects an expired session", async () => {
    const { service, employees, clock } = createHarness({ sessionTtlMinutes: 30 });
    await seedEmployee(employees);
    const login = await service.login("EMP-1001", PASSWORD, { ipAddress: null, userAgent: null });

    clock.advanceMs(31 * 60_000);

    await expectAuthError(service.authenticate(login.token), 401, "SESSION_EXPIRED");
  });

  it("rejects a session whose employee was suspended", async () => {
    const { service, employees } = createHarness();
    const employee = await seedEmployee(employees);
    const login = await service.login("EMP-1001", PASSWORD, { ipAddress: null, userAgent: null });

    employees.records.set(employee.id, { ...employee, status: "SUSPENDED" });

    await expectAuthError(service.authenticate(login.token), 401, "SESSION_EXPIRED");
  });

  it("touches last-used at most once a minute", async () => {
    const { service, employees, sessions, clock } = createHarness();
    await seedEmployee(employees);
    const login = await service.login("EMP-1001", PASSWORD, { ipAddress: null, userAgent: null });

    clock.advanceMs(30_000);
    await service.authenticate(login.token);
    const untouched = sessions.records.get(login.actor.sessionId);
    expect(untouched?.lastUsedAt.getTime()).toBe(untouched?.createdAt.getTime());

    clock.advanceMs(31_000);
    await service.authenticate(login.token);
    const touched = sessions.records.get(login.actor.sessionId);
    expect(touched?.lastUsedAt.getTime()).toBe(clock.now().getTime());
  });
});

describe("AuthService.logout and revocation", () => {
  it("revokes the current session on logout", async () => {
    const { service, employees, sessions } = createHarness();
    await seedEmployee(employees);
    const login = await service.login("EMP-1001", PASSWORD, { ipAddress: null, userAgent: null });

    await service.logout(login.token);

    expect(sessions.records.get(login.actor.sessionId)?.revokedReason).toBe("LOGOUT");
    await expectAuthError(service.authenticate(login.token), 401, "SESSION_EXPIRED");
  });

  it("treats an unknown or repeated logout as a no-op", async () => {
    const { service } = createHarness();

    await expect(service.logout(null)).resolves.toBeUndefined();
    await expect(service.logout("not-a-token")).resolves.toBeUndefined();
  });

  it("revokes every session after a privilege change", async () => {
    const { service, employees } = createHarness();
    const employee = await seedEmployee(employees);
    const first = await service.login("EMP-1001", PASSWORD, { ipAddress: null, userAgent: null });
    const second = await service.login("EMP-1001", PASSWORD, { ipAddress: null, userAgent: null });

    const revoked = await service.revokeAllForEmployee(employee.id, "PRIVILEGE_CHANGE");
    expect(revoked).toBe(2);

    await expectAuthError(service.authenticate(first.token), 401, "SESSION_EXPIRED");
    await expectAuthError(service.authenticate(second.token), 401, "SESSION_EXPIRED");
  });
});
