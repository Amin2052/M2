import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { Secret, TOTP } from "otpauth";

import type { EmployeeAuthRecord } from "../identity.types.js";
import type { AuthPolicy } from "../identity.ports.js";
import { SessionService } from "../session/session.service.js";
import { hashOpaqueToken } from "../tokens/token.service.js";
import { SecretCipher } from "./secret-cipher.js";
import { TwoFactorService } from "./two-factor.service.js";
import {
  FakeClock,
  InMemoryEmployeeRepository,
  InMemorySessionRepository,
  InMemoryTwoFactorChallengeRepository,
  InMemoryTwoFactorRepository,
  PASSWORDS,
  PASSWORD,
  authPolicy,
  expectHttpError,
  seedEmployee,
} from "../testing/in-memory.testing.js";

interface Harness {
  service: TwoFactorService;
  clock: FakeClock;
  employees: InMemoryEmployeeRepository;
  sessions: InMemorySessionRepository;
  methods: InMemoryTwoFactorRepository;
  challenges: InMemoryTwoFactorChallengeRepository;
  cipher: SecretCipher;
  policy: AuthPolicy;
}

const CONTEXT = { ipAddress: "203.0.113.40", userAgent: "vitest" };

function createHarness(
  options: { withCipher?: boolean; policy?: Partial<AuthPolicy> } = {},
): Harness {
  const clock = new FakeClock();
  const employees = new InMemoryEmployeeRepository();
  const sessions = new InMemorySessionRepository();
  const methods = new InMemoryTwoFactorRepository();
  const challenges = new InMemoryTwoFactorChallengeRepository();
  const policy = authPolicy(options.policy);
  const cipher = new SecretCipher(randomBytes(32));
  const sessionService = new SessionService(sessions, employees, policy, clock);

  const service = new TwoFactorService(
    challenges,
    methods,
    employees,
    sessionService,
    PASSWORDS,
    policy,
    clock,
    options.withCipher === false ? null : cipher,
  );

  return { service, clock, employees, sessions, methods, challenges, cipher, policy };
}

function totpCode(secretBase32: string, at: Date): string {
  return new TOTP({
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secretBase32),
  }).generate({ timestamp: at.getTime() });
}

/** Runs the full enrolment flow and returns what the employee would have seen. */
async function enrol(
  harness: Harness,
  overrides: Partial<EmployeeAuthRecord> = {},
): Promise<{ employee: EmployeeAuthRecord; secret: string; recoveryCodes: string[] }> {
  const employee = await seedEmployee(harness.employees, overrides);
  const ticket = await harness.service.beginChallenge(employee, CONTEXT);
  const enrolment = await harness.service.startEnrolment(ticket.token);
  const confirmed = await harness.service.confirmEnrolment(
    ticket.token,
    totpCode(enrolment.secret, harness.clock.now()),
    CONTEXT,
  );

  // The fake employee table does not know about the methods table, so mirror the
  // state change the Prisma repository would observe.
  harness.employees.records.set(employee.id, { ...employee, hasConfirmedTwoFactor: true });

  return { employee, secret: enrolment.secret, recoveryCodes: confirmed.recoveryCodes };
}

describe("TwoFactorService.beginChallenge", () => {
  it("issues an enrolment challenge for an account with no factor", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees, { isSuperAdmin: true });

    const ticket = await harness.service.beginChallenge(employee, CONTEXT);

    expect(ticket.purpose).toBe("ENROLMENT");
    expect(ticket.token.length).toBeGreaterThan(40);
    expect(ticket.expiresAt.getTime()).toBe(
      harness.clock.now().getTime() + harness.policy.twoFactorEnrolmentMinutes * 60_000,
    );

    const [stored] = [...harness.challenges.records.values()];
    expect(stored?.tokenHash).not.toBe(ticket.token);
    expect(JSON.stringify(stored)).not.toContain(ticket.token);
  });

  it("issues a login challenge for an enrolled account", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees, { hasConfirmedTwoFactor: true });

    const ticket = await harness.service.beginChallenge(employee, CONTEXT);

    expect(ticket.purpose).toBe("LOGIN");
    expect(ticket.expiresAt.getTime()).toBe(
      harness.clock.now().getTime() + harness.policy.twoFactorChallengeMinutes * 60_000,
    );
  });
});

describe("TwoFactorService.startEnrolment", () => {
  it("returns the otpauth URI and stores the secret encrypted", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees, { isSuperAdmin: true });
    const ticket = await harness.service.beginChallenge(employee, CONTEXT);

    const enrolment = await harness.service.startEnrolment(ticket.token);

    expect(enrolment.otpauthUrl.startsWith("otpauth://totp/")).toBe(true);
    expect(enrolment.otpauthUrl).toContain("issuer=BD%20Commerce%20Test");
    expect(enrolment.digits).toBe(6);
    expect(enrolment.period).toBe(30);

    const method = await harness.methods.findMethod(employee.id);
    expect(method?.confirmedAt).toBeNull();
    expect(method?.secretEncrypted).not.toContain(enrolment.secret);
    expect(harness.cipher.decrypt(method?.secretEncrypted ?? "")).toBe(enrolment.secret);
  });

  it("rejects a login challenge used for enrolment", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees, { hasConfirmedTwoFactor: true });
    const ticket = await harness.service.beginChallenge(employee, CONTEXT);

    await expectHttpError(
      harness.service.startEnrolment(ticket.token),
      401,
      "TWO_FACTOR_CHALLENGE_INVALID",
    );
  });

  it("rejects unknown, expired and consumed challenges", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees, { isSuperAdmin: true });

    await expectHttpError(
      harness.service.startEnrolment("not-a-real-challenge-token"),
      401,
      "TWO_FACTOR_CHALLENGE_INVALID",
    );

    const expired = await harness.service.beginChallenge(employee, CONTEXT);
    harness.clock.advanceMs(11 * 60_000);
    await expectHttpError(
      harness.service.startEnrolment(expired.token),
      401,
      "TWO_FACTOR_CHALLENGE_INVALID",
    );

    const consumed = await harness.service.beginChallenge(employee, CONTEXT);
    const stored = await harness.challenges.findByTokenHash(hashOpaqueToken(consumed.token));
    if (stored) await harness.challenges.consume(stored.id, harness.clock.now());
    await expectHttpError(
      harness.service.startEnrolment(consumed.token),
      401,
      "TWO_FACTOR_CHALLENGE_INVALID",
    );
  });

  it("refuses to re-enrol an account that already has a confirmed factor", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees, { isSuperAdmin: true });
    const ticket = await harness.service.beginChallenge(employee, CONTEXT);
    await harness.service.startEnrolment(ticket.token);
    await harness.methods.confirmMethod(employee.id, harness.clock.now());

    // Defence in depth: the account becomes enrolled while an enrolment challenge
    // is still live (for example a role change made from another session).
    harness.employees.records.set(employee.id, { ...employee, hasConfirmedTwoFactor: true });

    await expectHttpError(
      harness.service.startEnrolment(ticket.token),
      409,
      "TWO_FACTOR_ALREADY_ENROLLED",
    );
  });

  it("answers 503 when no encryption key is configured", async () => {
    const harness = createHarness({ withCipher: false });
    const employee = await seedEmployee(harness.employees, { isSuperAdmin: true });
    const ticket = await harness.service.beginChallenge(employee, CONTEXT);

    await expectHttpError(
      harness.service.startEnrolment(ticket.token),
      503,
      "TWO_FACTOR_UNAVAILABLE",
    );
  });
});

describe("TwoFactorService.confirmEnrolment", () => {
  it("activates the factor, returns ten recovery codes and opens a session", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees, { isSuperAdmin: true });
    const ticket = await harness.service.beginChallenge(employee, CONTEXT);
    const enrolment = await harness.service.startEnrolment(ticket.token);

    const confirmed = await harness.service.confirmEnrolment(
      ticket.token,
      totpCode(enrolment.secret, harness.clock.now()),
      CONTEXT,
    );

    expect(confirmed.recoveryCodes).toHaveLength(10);
    expect(
      confirmed.recoveryCodes.every((code) => /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/.test(code)),
    ).toBe(true);
    expect(confirmed.session.actor.employeeId).toBe(employee.id);
    expect(harness.sessions.records.size).toBe(1);

    const method = await harness.methods.findMethod(employee.id);
    expect(method?.confirmedAt).toBeInstanceOf(Date);
    expect(method?.lastUsedStep).not.toBeNull();

    // Only digests are stored, and each code is unique.
    const stored = harness.methods.recoveryCodes;
    expect(stored).toHaveLength(10);
    for (const code of confirmed.recoveryCodes) {
      expect(stored.some((row) => row.codeHash === code)).toBe(false);
    }
    expect(new Set(stored.map((row) => row.codeHash)).size).toBe(10);
  });

  it("rejects a wrong code and counts the attempt without confirming", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees, { isSuperAdmin: true });
    const ticket = await harness.service.beginChallenge(employee, CONTEXT);
    await harness.service.startEnrolment(ticket.token);

    await expectHttpError(
      harness.service.confirmEnrolment(ticket.token, "000000", CONTEXT),
      401,
      "TWO_FACTOR_INVALID_CODE",
    );

    expect((await harness.methods.findMethod(employee.id))?.confirmedAt).toBeNull();
    expect(harness.sessions.records.size).toBe(0);
    const [challenge] = [...harness.challenges.records.values()];
    expect(challenge?.attempts).toBe(1);
  });

  it("burns the challenge after the configured number of wrong codes", async () => {
    const harness = createHarness({ policy: { twoFactorMaxAttempts: 3 } });
    const employee = await seedEmployee(harness.employees, { isSuperAdmin: true });
    const ticket = await harness.service.beginChallenge(employee, CONTEXT);
    await harness.service.startEnrolment(ticket.token);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await expectHttpError(
        harness.service.confirmEnrolment(ticket.token, "000000", CONTEXT),
        401,
        "TWO_FACTOR_INVALID_CODE",
      );
    }

    await expectHttpError(
      harness.service.confirmEnrolment(ticket.token, "000000", CONTEXT),
      401,
      "TWO_FACTOR_CHALLENGE_INVALID",
    );
  });
});

describe("TwoFactorService.completeLogin", () => {
  it("exchanges a valid TOTP code for a session", async () => {
    const harness = createHarness();
    const { employee, secret } = await enrol(harness, { isSuperAdmin: true });
    harness.clock.advanceMs(30_000);

    const ticket = await harness.service.beginChallenge(
      { ...employee, hasConfirmedTwoFactor: true },
      CONTEXT,
    );
    const session = await harness.service.completeLogin(
      ticket.token,
      totpCode(secret, harness.clock.now()),
      CONTEXT,
    );

    expect(session.actor.employeeId).toBe(employee.id);
    expect(session.actor.isSuperAdmin).toBe(true);
    expect(harness.sessions.records.size).toBe(2);
  });

  it("rejects a replayed TOTP code inside its window", async () => {
    const harness = createHarness();
    const { employee, secret } = await enrol(harness, { isSuperAdmin: true });
    harness.clock.advanceMs(30_000);

    const first = await harness.service.beginChallenge(
      { ...employee, hasConfirmedTwoFactor: true },
      CONTEXT,
    );
    const code = totpCode(secret, harness.clock.now());
    await harness.service.completeLogin(first.token, code, CONTEXT);

    const second = await harness.service.beginChallenge(
      { ...employee, hasConfirmedTwoFactor: true },
      CONTEXT,
    );
    await expectHttpError(
      harness.service.completeLogin(second.token, code, CONTEXT),
      401,
      "TWO_FACTOR_INVALID_CODE",
    );
  });

  it("accepts a recovery code once and marks it used", async () => {
    const harness = createHarness();
    const { employee, recoveryCodes } = await enrol(harness, { isSuperAdmin: true });
    const [firstCode] = recoveryCodes;
    if (!firstCode) throw new Error("expected recovery codes");

    const ticket = await harness.service.beginChallenge(
      { ...employee, hasConfirmedTwoFactor: true },
      CONTEXT,
    );
    const session = await harness.service.completeLogin(ticket.token, firstCode, CONTEXT);
    expect(session.actor.employeeId).toBe(employee.id);

    const second = await harness.service.beginChallenge(
      { ...employee, hasConfirmedTwoFactor: true },
      CONTEXT,
    );
    await expectHttpError(
      harness.service.completeLogin(second.token, firstCode, CONTEXT),
      401,
      "TWO_FACTOR_INVALID_CODE",
    );

    const used = harness.methods.recoveryCodes.filter((code) => code.usedAt !== null);
    expect(used).toHaveLength(1);
  });

  it("accepts a recovery code typed without separators or in lowercase", async () => {
    const harness = createHarness();
    const { employee, recoveryCodes } = await enrol(harness, { isSuperAdmin: true });
    const [firstCode] = recoveryCodes;
    if (!firstCode) throw new Error("expected recovery codes");

    const ticket = await harness.service.beginChallenge(
      { ...employee, hasConfirmedTwoFactor: true },
      CONTEXT,
    );
    const typed = firstCode.replace(/-/g, "").toLowerCase();

    await expect(
      harness.service.completeLogin(ticket.token, typed, CONTEXT),
    ).resolves.toMatchObject({ actor: { employeeId: employee.id } });
  });

  it("rejects an expired login challenge", async () => {
    const harness = createHarness();
    const { employee, secret } = await enrol(harness, { isSuperAdmin: true });
    harness.clock.advanceMs(30_000);

    const ticket = await harness.service.beginChallenge(
      { ...employee, hasConfirmedTwoFactor: true },
      CONTEXT,
    );
    harness.clock.advanceMs(6 * 60_000);

    await expectHttpError(
      harness.service.completeLogin(ticket.token, totpCode(secret, harness.clock.now()), CONTEXT),
      401,
      "TWO_FACTOR_CHALLENGE_INVALID",
    );
  });

  it("refuses to complete a login for an account with no confirmed factor", async () => {
    const harness = createHarness();
    const employee = await seedEmployee(harness.employees, { hasConfirmedTwoFactor: true });
    const ticket = await harness.service.beginChallenge(employee, CONTEXT);

    await expectHttpError(
      harness.service.completeLogin(ticket.token, "123456", CONTEXT),
      409,
      "TWO_FACTOR_NOT_ENROLLED",
    );
  });
});

describe("TwoFactorService.disable", () => {
  it("turns the factor off for a role that does not require it and revokes every session", async () => {
    const harness = createHarness();
    const { employee, secret } = await enrol(harness, { permissions: ["orders.view"] });
    harness.clock.advanceMs(30_000);

    await harness.service.disable(employee.id, PASSWORD, totpCode(secret, harness.clock.now()));

    expect(await harness.methods.findMethod(employee.id)).toBeNull();
    expect(harness.methods.recoveryCodes).toHaveLength(0);
    expect([...harness.sessions.records.values()].every((session) => session.revokedAt)).toBe(true);
  });

  it("refuses to disable for a role that policy requires to have 2FA", async () => {
    const harness = createHarness();
    const { employee, secret } = await enrol(harness, { isSuperAdmin: true });
    harness.clock.advanceMs(30_000);

    await expectHttpError(
      harness.service.disable(employee.id, PASSWORD, totpCode(secret, harness.clock.now())),
      403,
      "TWO_FACTOR_REQUIRED_BY_POLICY",
    );
  });

  it("requires the current password", async () => {
    const harness = createHarness();
    const { employee, secret } = await enrol(harness, { permissions: ["orders.view"] });
    harness.clock.advanceMs(30_000);

    await expectHttpError(
      harness.service.disable(employee.id, "wrong-password", totpCode(secret, harness.clock.now())),
      401,
      "INVALID_CREDENTIALS",
    );
  });

  it("requires a valid code", async () => {
    const harness = createHarness();
    const { employee } = await enrol(harness, { permissions: ["orders.view"] });

    await expectHttpError(
      harness.service.disable(employee.id, PASSWORD, "000000"),
      401,
      "TWO_FACTOR_INVALID_CODE",
    );
    expect(await harness.methods.findMethod(employee.id)).not.toBeNull();
  });
});
