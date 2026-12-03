import { Inject, Injectable, Optional } from "@nestjs/common";
import { requiresTwoFactor } from "@bd/contracts";

import { AuditService } from "../../audit/audit.service.js";
import { AUDIT_ACTIONS } from "../../audit/audit.types.js";

import {
  authenticationRequired,
  invalidCredentials,
  twoFactorAlreadyEnrolled,
  twoFactorChallengeInvalid,
  twoFactorInvalidCode,
  twoFactorNotEnrolled,
  twoFactorRequiredByPolicy,
  twoFactorUnavailable,
} from "../auth.errors.js";
import {
  AUTH_POLICY,
  CLOCK,
  EmployeeRepository,
  SECRET_CIPHER,
  TwoFactorChallengeRepository,
  TwoFactorRepository,
} from "../identity.ports.js";
import type { AuthPolicy, Clock } from "../identity.ports.js";
import type {
  AuthenticatedStaff,
  EmployeeAuthRecord,
  TwoFactorChallengeRecord,
  TwoFactorPurpose,
} from "../identity.types.js";
import { PasswordService } from "../password/password.service.js";
import { SessionService, type SessionContext } from "../session/session.service.js";
import { createOpaqueToken, hashOpaqueToken } from "../tokens/token.service.js";
import { SecretCipher } from "./secret-cipher.js";
import {
  generateRecoveryCodes,
  hashRecoveryCode,
  normalizeRecoveryCode,
} from "./recovery-codes.js";
import { createTotpEnrolment, verifyTotpCode } from "./totp.js";

const MAX_USER_AGENT_LENGTH = 512;

export interface TwoFactorChallengeTicket {
  token: string;
  purpose: TwoFactorPurpose;
  expiresAt: Date;
}

export interface EnrolmentDetails {
  otpauthUrl: string;
  secret: string;
  digits: number;
  period: number;
}

export interface ConfirmedEnrolment {
  session: AuthenticatedStaff;
  recoveryCodes: string[];
}

/**
 * Two-factor authentication (workplan section 2: mandatory for Super Admin and
 * any role holding refund, settings or staff permissions).
 *
 * No session is created before the second factor succeeds. The password step
 * issues a single-use, purpose-bound challenge, and the challenge is burned
 * after a small number of wrong codes so a six-digit space cannot be walked.
 */
@Injectable()
export class TwoFactorService {
  constructor(
    private readonly challenges: TwoFactorChallengeRepository,
    private readonly methods: TwoFactorRepository,
    private readonly employees: EmployeeRepository,
    private readonly sessions: SessionService,
    private readonly passwords: PasswordService,
    @Inject(AUTH_POLICY) private readonly policy: AuthPolicy,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(SECRET_CIPHER) private readonly cipher: SecretCipher | null,
    @Optional() private readonly audit?: AuditService,
  ) {}

  /**
   * Issues a challenge after a correct password. The purpose follows the account
   * state: an enrolled employee verifies, an unenrolled one enrols first.
   */
  async beginChallenge(
    employee: EmployeeAuthRecord,
    context: SessionContext,
  ): Promise<TwoFactorChallengeTicket> {
    const purpose: TwoFactorPurpose = employee.hasConfirmedTwoFactor ? "LOGIN" : "ENROLMENT";
    const minutes =
      purpose === "LOGIN"
        ? this.policy.twoFactorChallengeMinutes
        : this.policy.twoFactorEnrolmentMinutes;

    const now = this.clock.now();
    const token = createOpaqueToken();

    const record = await this.challenges.create({
      employeeId: employee.id,
      purpose,
      tokenHash: hashOpaqueToken(token),
      expiresAt: new Date(now.getTime() + minutes * 60_000),
      createdAt: now,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent ? context.userAgent.slice(0, MAX_USER_AGENT_LENGTH) : null,
    });

    return { token, purpose, expiresAt: record.expiresAt };
  }

  /** Returns the secret and otpauth URI once, so the employee can pair an app. */
  async startEnrolment(challengeToken: string): Promise<EnrolmentDetails> {
    const { employee } = await this.resolveChallenge(challengeToken, "ENROLMENT");
    if (employee.hasConfirmedTwoFactor) throw twoFactorAlreadyEnrolled();

    const cipher = this.requireCipher();
    const enrolment = createTotpEnrolment(this.policy.twoFactorIssuer, employee.employeeCode);
    await this.methods.savePendingMethod(employee.id, cipher.encrypt(enrolment.secretBase32));

    return {
      otpauthUrl: enrolment.otpauthUrl,
      secret: enrolment.secretBase32,
      digits: enrolment.digits,
      period: enrolment.period,
    };
  }

  /**
   * Confirms the pairing, activates the factor, issues recovery codes and opens
   * the first session. Recovery codes are shown once and stored only as digests.
   */
  async confirmEnrolment(
    challengeToken: string,
    code: string,
    context: SessionContext,
  ): Promise<ConfirmedEnrolment> {
    const { employee, challenge } = await this.resolveChallenge(challengeToken, "ENROLMENT");
    const cipher = this.requireCipher();

    const method = await this.methods.findMethod(employee.id);
    if (!method) throw twoFactorNotEnrolled();

    const now = this.clock.now();
    const verification = verifyTotpCode({
      secretBase32: this.decryptSecret(cipher, method.secretEncrypted),
      code,
      at: now,
      afterStep: null,
    });
    if (!verification.valid) {
      await this.registerFailure(challenge);
      throw twoFactorInvalidCode();
    }

    await this.methods.confirmMethod(employee.id, now);
    await this.methods.recordCodeUsed(employee.id, verification.step, now);

    const recoveryCodes = generateRecoveryCodes();
    await this.methods.replaceRecoveryCodes(
      employee.id,
      recoveryCodes.map((recoveryCode) => hashRecoveryCode(recoveryCode)),
      now,
    );

    await this.challenges.consume(challenge.id, now);

    const confirmed = await this.employees.findById(employee.id);
    if (!confirmed || confirmed.status !== "ACTIVE") throw authenticationRequired();

    const session = await this.sessions.open(confirmed, context);

    await this.audit?.recordStaffAction(
      {
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        email: employee.email,
        sessionId: session.actor.sessionId,
      },
      {
        action: AUDIT_ACTIONS.twoFactorEnabled,
        entityType: "employee",
        entityId: employee.id,
        summary: "Two-factor authentication enabled",
        metadata: { recoveryCodesIssued: recoveryCodes.length },
        ipAddress: context.ipAddress,
      },
    );

    return { session, recoveryCodes };
  }

  /**
   * Completes a sign-in: a valid TOTP code or an unused recovery code is
   * exchanged for a session. TOTP steps are recorded so a code cannot be reused
   * inside its validity window.
   */
  async completeLogin(
    challengeToken: string,
    code: string,
    context: SessionContext,
  ): Promise<AuthenticatedStaff> {
    const { employee, challenge } = await this.resolveChallenge(challengeToken, "LOGIN");
    const cipher = this.requireCipher();

    const method = await this.methods.findMethod(employee.id);
    if (!method || !method.confirmedAt) throw twoFactorNotEnrolled();

    const now = this.clock.now();
    const outcome = await this.verifySecondFactor(cipher, employee, method, code, now);
    if (!outcome.valid) {
      await this.registerFailure(challenge);
      throw twoFactorInvalidCode();
    }

    await this.challenges.consume(challenge.id, now);

    const session = await this.sessions.open(employee, context);

    await this.audit?.recordStaffAction(
      {
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        email: employee.email,
        sessionId: session.actor.sessionId,
      },
      {
        action: AUDIT_ACTIONS.loginSucceeded,
        entityType: "employee",
        entityId: employee.id,
        summary: "Second factor accepted",
        metadata: { method: "TOTP_OR_RECOVERY" },
        ipAddress: context.ipAddress,
      },
    );

    return session;
  }

  /**
   * Turns 2FA off for an account whose role does not require it. All sessions are
   * revoked afterwards, so a stolen session cannot outlive the weaker setting.
   */
  async disable(employeeId: string, password: string, code: string): Promise<void> {
    const employee = await this.employees.findById(employeeId);
    if (!employee || employee.status !== "ACTIVE") throw authenticationRequired();

    if (
      employee.twoFactorRequired ||
      requiresTwoFactor(employee.isSuperAdmin, employee.permissions)
    ) {
      throw twoFactorRequiredByPolicy();
    }

    const passwordMatches = await this.passwords.verify(employee.passwordHash, password);
    if (!passwordMatches) throw invalidCredentials();

    const method = await this.methods.findMethod(employee.id);
    if (!method || !method.confirmedAt) throw twoFactorNotEnrolled();

    const cipher = this.requireCipher();
    const now = this.clock.now();
    const outcome = await this.verifySecondFactor(cipher, employee, method, code, now);
    if (!outcome.valid) throw twoFactorInvalidCode();

    await this.methods.deleteMethod(employee.id);
    await this.sessions.revokeAllForEmployee(employee.id, "PRIVILEGE_CHANGE");

    await this.audit?.recordStaffAction(
      {
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        email: employee.email,
      },
      {
        action: AUDIT_ACTIONS.twoFactorDisabled,
        entityType: "employee",
        entityId: employee.id,
        summary: "Two-factor authentication disabled",
      },
    );
  }

  private async verifySecondFactor(
    cipher: SecretCipher,
    employee: EmployeeAuthRecord,
    method: { secretEncrypted: string; lastUsedStep: number | null },
    code: string,
    now: Date,
  ): Promise<{ valid: boolean }> {
    const compact = code.replace(/[\s-]/g, "");

    if (/^\d{6}$/.test(compact)) {
      const verification = verifyTotpCode({
        secretBase32: this.decryptSecret(cipher, method.secretEncrypted),
        code: compact,
        at: now,
        afterStep: method.lastUsedStep,
      });
      if (verification.valid) {
        await this.methods.recordCodeUsed(employee.id, verification.step, now);
      }
      return { valid: verification.valid };
    }

    const normalized = normalizeRecoveryCode(code);
    if (!normalized) return { valid: false };

    const consumed = await this.methods.consumeRecoveryCode(
      employee.id,
      hashRecoveryCode(normalized),
      now,
    );
    return { valid: consumed };
  }

  private async resolveChallenge(
    token: string,
    purpose: TwoFactorPurpose,
  ): Promise<{ challenge: TwoFactorChallengeRecord; employee: EmployeeAuthRecord }> {
    if (!token || token.length > 512) throw twoFactorChallengeInvalid();

    const challenge = await this.challenges.findByTokenHash(hashOpaqueToken(token));
    if (!challenge || challenge.consumedAt || challenge.purpose !== purpose) {
      throw twoFactorChallengeInvalid();
    }
    if (challenge.expiresAt.getTime() <= this.clock.now().getTime()) {
      throw twoFactorChallengeInvalid();
    }

    const employee = await this.employees.findById(challenge.employeeId);
    if (!employee || employee.status !== "ACTIVE") throw twoFactorChallengeInvalid();

    return { challenge, employee };
  }

  private async registerFailure(challenge: TwoFactorChallengeRecord): Promise<void> {
    await this.challenges.registerFailure(
      challenge.id,
      this.clock.now(),
      this.policy.twoFactorMaxAttempts,
    );
  }

  private requireCipher(): SecretCipher {
    if (!this.cipher) throw twoFactorUnavailable();
    return this.cipher;
  }

  private decryptSecret(cipher: SecretCipher, secretEncrypted: string): string {
    try {
      return cipher.decrypt(secretEncrypted);
    } catch {
      // A rotated or corrupted key must read as "invalid code", not a 500.
      throw twoFactorUnavailable();
    }
  }
}
