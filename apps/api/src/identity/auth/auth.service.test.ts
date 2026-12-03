import { describe, expect, it } from "vitest";

import { AuthService } from "./auth.service.js";
import type { AuthPolicy } from "../identity.ports.js";
import type { AuthenticatedStaff, EmployeeAuthRecord } from "../identity.types.js";
import { PasswordService } from "../password/password.service.js";
import { SessionService } from "../session/session.service.js";
import { hashOpaqueToken } from "../tokens/token.service.js";
import {
  FakeClock,
  InMemoryEmployeeRepository,
  InMemoryLoginAttemptRepository,
  InMemorySessionRepository,
  PASSWORD,
  PASSWORDS,
  authPolicy,
  expectHttpError,
  seedEmployee,
} from "../testing/in-memory.testing.js";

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
  const policy = authPolicy(policyOverrides);
  const sessionService = new SessionService(sessions, employees, policy, clock);

  return {
    service: new AuthService(employees, attempts, PASSWORDS, sessionService, policy, clock),
    clock,
    employees,
    sessions,
    attempts,
    policy,
  };
}

const CONTEXT = { ipAddress: "203.0.113.10", userAgent: "vitest" };

async function signIn(
  harness: Harness,
  identifier = "EMP-1001",
  password = PASSWORD,
): Promise<AuthenticatedStaff> {
  const result = await harness.service.login(identifier, password, CONTEXT);
  if (result.status !== "AUTHENTICATED") {
    throw new Error(`Expected an authenticated session, received ${result.status}`);
  }
  return result.session;
}

describe("AuthService.login", () => {
  it("opens a session for valid credentials and returns the actor", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees);

    const result = await harness.service.login("manager@example.com", PASSWORD, CONTEXT);

    expect(result.status).toBe("AUTHENTICATED");
    if (result.status !== "AUTHENTICATED") return;

    expect(result.session.actor.employeeId).toBe(employee.id);
    expect(result.session.actor.permissions).toEqual(["orders.view", "orders.edit"]);
    expect(result.session.token.length).toBeGreaterThan(40);
    expect(harness.sessions.records.size).toBe(1);

    const [stored] = [...harness.sessions.records.values()];
    expect(stored?.tokenHash).toBe(hashOpaqueToken(result.session.token));
    expect(stored?.tokenHash).not.toBe(result.session.token);
    expect(stored?.expiresAt.getTime()).toBe(result.session.expiresAt.getTime());
  });

  it("accepts the employee code case-insensitively", async () => {
    const harness = createHarness();
    await seedEmployee(harness.employees, { employeeCode: "EMP-1001" });

    const session = await signIn(harness, "emp-1001");

    expect(session.actor.employeeCode).toBe("EMP-1001");
  });

  it("rejects an unknown identifier with a generic error and records the attempt", async () => {
    const harness = createHarness();

    await expectHttpError(
      harness.service.login("nobody@example.com", PASSWORD, CONTEXT),
      401,
      "INVALID_CREDENTIALS",
    );

    expect(harness.attempts.attempts).toHaveLength(1);
    expect(harness.attempts.attempts[0]).toMatchObject({
      employeeId: null,
      identifier: "nobody@example.com",
      succeeded: false,
      failureReason: "INVALID_CREDENTIALS",
    });
  });

  it("rejects a wrong password, counts the failure and gives nothing away", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees);

    await expectHttpError(
      harness.service.login("EMP-1001", "wrong-password", CONTEXT),
      401,
      "INVALID_CREDENTIALS",
    );

    expect(harness.employees.records.get(employee.id)?.failedLoginCount).toBe(1);
    expect(harness.sessions.records.size).toBe(0);
    expect(harness.attempts.attempts[0]).toMatchObject({
      employeeId: employee.id,
      failureReason: "INVALID_CREDENTIALS",
    });
  });

  it("locks the account after the configured failures and unlocks after the window", async () => {
    const harness = createHarness({ maxFailedLogins: 3, lockoutMinutes: 15 });
    const employee = await seedEmployee(harness.employees);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await expectHttpError(
        harness.service.login("EMP-1001", "wrong-password", CONTEXT),
        401,
        "INVALID_CREDENTIALS",
      );
    }

    const locked = harness.employees.records.get(employee.id);
    expect(locked?.failedLoginCount).toBe(3);
    expect(locked?.lockedUntil).toBeInstanceOf(Date);

    await expectHttpError(
      harness.service.login("EMP-1001", PASSWORD, CONTEXT),
      401,
      "INVALID_CREDENTIALS",
    );

    harness.clock.advanceMs(16 * 60_000);

    const session = await signIn(harness);
    expect(session.actor.employeeId).toBe(employee.id);
    expect(harness.employees.records.get(employee.id)?.failedLoginCount).toBe(0);
  });

  it("gives a full fresh allowance once a lockout has expired", async () => {
    const harness = createHarness({ maxFailedLogins: 3, lockoutMinutes: 15 });
    const employee = await seedEmployee(harness.employees);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await expectHttpError(
        harness.service.login("EMP-1001", "wrong-password", CONTEXT),
        401,
        "INVALID_CREDENTIALS",
      );
    }

    harness.clock.advanceMs(16 * 60_000);

    // One mistake after the window must not immediately re-lock the account.
    await expectHttpError(
      harness.service.login("EMP-1001", "wrong-password", CONTEXT),
      401,
      "INVALID_CREDENTIALS",
    );
    const afterExpiry = harness.employees.records.get(employee.id);
    expect(afterExpiry?.failedLoginCount).toBe(1);
    expect(afterExpiry?.lockedUntil).toBeNull();

    await expect(signIn(harness)).resolves.toMatchObject({ actor: { employeeId: employee.id } });
  });

  it("refuses suspended and disabled accounts with the same generic error", async () => {
    for (const status of ["SUSPENDED", "DISABLED"] as const) {
      const harness = createHarness();
      await seedEmployee(harness.employees, { status });

      await expectHttpError(
        harness.service.login("EMP-1001", PASSWORD, CONTEXT),
        401,
        "INVALID_CREDENTIALS",
      );
    }
  });

  it("returns a second-factor challenge instead of a session for a privileged account", async () => {
    const harness = createHarness();
    await seedEmployee(harness.employees, { isSuperAdmin: true, permissions: ["settings.edit"] });

    const result = await harness.service.login("EMP-1001", PASSWORD, CONTEXT);

    expect(result.status).toBe("SECOND_FACTOR_REQUIRED");
    expect(harness.sessions.records.size).toBe(0);
    expect(harness.attempts.attempts[0]).toMatchObject({
      succeeded: false,
      failureReason: "TWO_FACTOR_REQUIRED",
    });
  });

  it("requires a second factor for a role that holds a sensitive permission", async () => {
    const harness = createHarness();
    await seedEmployee(harness.employees, { permissions: ["payments.refund"] });

    const result = await harness.service.login("EMP-1001", PASSWORD, CONTEXT);

    expect(result.status).toBe("SECOND_FACTOR_REQUIRED");
    expect(harness.sessions.records.size).toBe(0);
  });

  it("never opens a session at the password step for an enrolled factor", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees, { twoFactorRequired: true });
    harness.employees.records.set(employee.id, { ...employee, hasConfirmedTwoFactor: true });

    const result = await harness.service.login("EMP-1001", PASSWORD, CONTEXT);

    // The role does not require the second check to happen inside login; the
    // challenge is issued and the session follows the code exchange.
    expect(result.status).toBe("SECOND_FACTOR_REQUIRED");
    expect(harness.sessions.records.size).toBe(0);
  });

  it("rate limits repeated attempts per IP and per identifier", async () => {
    const harness = createHarness({ loginAttemptsPerMinute: 2 });
    await seedEmployee(harness.employees);

    const attempt = () => harness.service.login("EMP-1001", "wrong-password", CONTEXT);

    await expectHttpError(attempt(), 401, "INVALID_CREDENTIALS");
    await expectHttpError(attempt(), 401, "INVALID_CREDENTIALS");
    await expectHttpError(attempt(), 429, "TOO_MANY_ATTEMPTS");

    harness.clock.advanceMs(61_000);
    await expectHttpError(attempt(), 401, "INVALID_CREDENTIALS");
  });

  it("re-hashes a password stored with weaker parameters", async () => {
    const harness = createHarness();
    const weakHash = await new PasswordService({ memoryCost: 4096, timeCost: 1 }).hash(PASSWORD);
    const employee = await seedEmployee(harness.employees, { passwordHash: weakHash });

    await signIn(harness);

    const stored = harness.employees.records.get(employee.id)?.passwordHash ?? "";
    expect(stored).not.toBe(weakHash);
    expect(PASSWORDS.needsRehash(stored)).toBe(false);
  });
});

describe("AuthService.authenticate", () => {
  it("resolves a live session to the staff actor", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees);
    const session = await signIn(harness);

    const authenticated = await harness.service.authenticate(session.token);

    expect(authenticated.actor.employeeId).toBe(employee.id);
    expect(authenticated.actor.sessionId).toBe(session.actor.sessionId);
    expect(authenticated.expiresAt.getTime()).toBe(session.expiresAt.getTime());
  });

  it("rejects missing, unknown and over-long tokens", async () => {
    const harness = createHarness();

    await expectHttpError(harness.service.authenticate(null), 401, "AUTHENTICATION_REQUIRED");
    await expectHttpError(
      harness.service.authenticate("unknown-token"),
      401,
      "AUTHENTICATION_REQUIRED",
    );
    await expectHttpError(
      harness.service.authenticate("x".repeat(600)),
      401,
      "AUTHENTICATION_REQUIRED",
    );
  });

  it("rejects an expired session", async () => {
    const harness = createHarness({ sessionTtlMinutes: 30 });
    await seedEmployee(harness.employees);
    const session = await signIn(harness);

    harness.clock.advanceMs(31 * 60_000);

    await expectHttpError(harness.service.authenticate(session.token), 401, "SESSION_EXPIRED");
  });

  it("rejects a session whose employee was suspended", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees);
    const session = await signIn(harness);

    harness.employees.records.set(employee.id, { ...employee, status: "SUSPENDED" });

    await expectHttpError(harness.service.authenticate(session.token), 401, "SESSION_EXPIRED");
  });

  it("touches last-used at most once a minute", async () => {
    const harness = createHarness();
    await seedEmployee(harness.employees);
    const session = await signIn(harness);

    harness.clock.advanceMs(30_000);
    await harness.service.authenticate(session.token);
    const untouched = harness.sessions.records.get(session.actor.sessionId);
    expect(untouched?.lastUsedAt.getTime()).toBe(untouched?.createdAt.getTime());

    harness.clock.advanceMs(31_000);
    await harness.service.authenticate(session.token);
    const touched = harness.sessions.records.get(session.actor.sessionId);
    expect(touched?.lastUsedAt.getTime()).toBe(harness.clock.now().getTime());
  });
});

describe("AuthService.logout and revocation", () => {
  it("revokes the current session on logout", async () => {
    const harness = createHarness();
    await seedEmployee(harness.employees);
    const session = await signIn(harness);

    await harness.service.logout(session.token);

    expect(harness.sessions.records.get(session.actor.sessionId)?.revokedReason).toBe("LOGOUT");
    await expectHttpError(harness.service.authenticate(session.token), 401, "SESSION_EXPIRED");
  });

  it("treats an unknown or repeated logout as a no-op", async () => {
    const harness = createHarness();

    await expect(harness.service.logout(null)).resolves.toBeUndefined();
    await expect(harness.service.logout("not-a-token")).resolves.toBeUndefined();
  });

  it("revokes every session after a privilege change", async () => {
    const harness = createHarness();
    const employee: EmployeeAuthRecord = await seedEmployee(harness.employees);
    const first = await signIn(harness);
    const second = await signIn(harness);

    const revoked = await harness.service.revokeAllForEmployee(employee.id, "PRIVILEGE_CHANGE");
    expect(revoked).toBe(2);

    await expectHttpError(harness.service.authenticate(first.token), 401, "SESSION_EXPIRED");
    await expectHttpError(harness.service.authenticate(second.token), 401, "SESSION_EXPIRED");
  });
});
