import { Module } from "@nestjs/common";

import { ENV } from "../config/env.provider.js";
import type { AppEnv } from "../config/env.js";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthController } from "./auth/auth.controller.js";
import { AuthService } from "./auth/auth.service.js";
import {
  AUTH_POLICY,
  CLOCK,
  EmployeeRepository,
  LoginAttemptRepository,
  PasswordResetTokenRepository,
  SECRET_CIPHER,
  SessionRepository,
  SYSTEM_CLOCK,
  TwoFactorChallengeRepository,
  TwoFactorRepository,
  type AuthPolicy,
} from "./identity.ports.js";
import { PasswordService } from "./password/password.service.js";
import {
  PrismaEmployeeRepository,
  PrismaLoginAttemptRepository,
  PrismaPasswordResetTokenRepository,
  PrismaSessionRepository,
} from "./prisma/prisma-identity.repositories.js";
import {
  PrismaTwoFactorChallengeRepository,
  PrismaTwoFactorRepository,
} from "./prisma/prisma-two-factor.repositories.js";
import { PasswordResetService } from "./password-reset/password-reset.service.js";
import { SessionService } from "./session/session.service.js";
import { SecretCipher } from "./two-factor/secret-cipher.js";
import { TwoFactorService } from "./two-factor/two-factor.service.js";

@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [
    PrismaEmployeeRepository,
    PrismaSessionRepository,
    PrismaLoginAttemptRepository,
    PrismaPasswordResetTokenRepository,
    PrismaTwoFactorRepository,
    PrismaTwoFactorChallengeRepository,
    { provide: EmployeeRepository, useExisting: PrismaEmployeeRepository },
    { provide: SessionRepository, useExisting: PrismaSessionRepository },
    { provide: LoginAttemptRepository, useExisting: PrismaLoginAttemptRepository },
    {
      provide: PasswordResetTokenRepository,
      useExisting: PrismaPasswordResetTokenRepository,
    },
    { provide: TwoFactorRepository, useExisting: PrismaTwoFactorRepository },
    {
      provide: TwoFactorChallengeRepository,
      useExisting: PrismaTwoFactorChallengeRepository,
    },
    {
      provide: PasswordService,
      inject: [ENV],
      useFactory: (env: AppEnv) =>
        new PasswordService({
          memoryCost: env.STAFF_ARGON2_MEMORY_KIB,
          timeCost: env.STAFF_ARGON2_TIME_COST,
        }),
    },
    {
      provide: AUTH_POLICY,
      inject: [ENV],
      useFactory: (env: AppEnv): AuthPolicy => ({
        sessionTtlMinutes: env.STAFF_SESSION_TTL_MINUTES,
        maxFailedLogins: env.STAFF_MAX_FAILED_LOGINS,
        lockoutMinutes: env.STAFF_LOCKOUT_MINUTES,
        loginAttemptsPerMinute: env.STAFF_LOGIN_ATTEMPTS_PER_MINUTE,
        twoFactorChallengeMinutes: env.STAFF_TWO_FACTOR_CHALLENGE_MINUTES,
        twoFactorEnrolmentMinutes: env.STAFF_TWO_FACTOR_ENROLMENT_MINUTES,
        twoFactorMaxAttempts: env.STAFF_TWO_FACTOR_MAX_ATTEMPTS,
        twoFactorIssuer: env.TWO_FACTOR_ISSUER,
      }),
    },
    {
      // AES-GCM key for the TOTP secret. Null disables 2FA endpoints with a clear
      // 503 instead of falling back to an invented default key.
      provide: SECRET_CIPHER,
      inject: [ENV],
      useFactory: (env: AppEnv): SecretCipher | null =>
        SecretCipher.fromBase64Key(env.APP_ENCRYPTION_KEY),
    },
    { provide: CLOCK, useValue: SYSTEM_CLOCK },
    SessionService,
    TwoFactorService,
    PasswordResetService,
    AuthService,
  ],
  exports: [
    AuthService,
    SessionService,
    TwoFactorService,
    PasswordService,
    PasswordResetService,
    EmployeeRepository,
    SessionRepository,
  ],
})
export class IdentityModule {}
