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
  SessionRepository,
  SYSTEM_CLOCK,
  type AuthPolicy,
} from "./identity.ports.js";
import { PasswordService } from "./password/password.service.js";
import {
  PrismaEmployeeRepository,
  PrismaLoginAttemptRepository,
  PrismaSessionRepository,
} from "./prisma/prisma-identity.repositories.js";

@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [
    PrismaEmployeeRepository,
    PrismaSessionRepository,
    PrismaLoginAttemptRepository,
    { provide: EmployeeRepository, useExisting: PrismaEmployeeRepository },
    { provide: SessionRepository, useExisting: PrismaSessionRepository },
    { provide: LoginAttemptRepository, useExisting: PrismaLoginAttemptRepository },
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
      }),
    },
    { provide: CLOCK, useValue: SYSTEM_CLOCK },
    AuthService,
  ],
  exports: [AuthService, PasswordService, EmployeeRepository, SessionRepository],
})
export class IdentityModule {}
