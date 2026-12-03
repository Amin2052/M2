import type { PermissionKey, StaffActor } from "@bd/contracts";

/** Domain types for staff identity. Kept free of Prisma so services stay testable. */

export const EMPLOYEE_STATUSES = ["ACTIVE", "SUSPENDED", "DISABLED"] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export const SESSION_REVOCATION_REASONS = [
  "LOGOUT",
  "PASSWORD_CHANGE",
  "PRIVILEGE_CHANGE",
  "ADMIN_REVOKE",
  "ROTATED",
] as const;
export type SessionRevocationReason = (typeof SESSION_REVOCATION_REASONS)[number];

export const LOGIN_FAILURE_REASONS = [
  "INVALID_CREDENTIALS",
  "ACCOUNT_LOCKED",
  "ACCOUNT_SUSPENDED",
  "TWO_FACTOR_REQUIRED",
  "RATE_LIMITED",
] as const;
export type LoginFailureReason = (typeof LOGIN_FAILURE_REASONS)[number];

/** Everything the sign-in path needs to know about an employee. */
export interface EmployeeAuthRecord {
  id: string;
  employeeCode: string;
  email: string;
  fullName: string;
  passwordHash: string;
  roleId: string;
  roleName: string;
  status: EmployeeStatus;
  isSuperAdmin: boolean;
  twoFactorRequired: boolean;
  mustChangePassword: boolean;
  failedLoginCount: number;
  lockedUntil: Date | null;
  hasConfirmedTwoFactor: boolean;
  permissions: PermissionKey[];
}

export interface SessionRecord {
  id: string;
  employeeId: string;
  tokenHash: string;
  createdAt: Date;
  lastUsedAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  revokedReason: SessionRevocationReason | null;
}

export interface NewSession {
  employeeId: string;
  tokenHash: string;
  createdAt: Date;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface LoginAttemptInput {
  employeeId: string | null;
  identifier: string;
  succeeded: boolean;
  failureReason: LoginFailureReason | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
}

export const TWO_FACTOR_PURPOSES = ["LOGIN", "ENROLMENT"] as const;
export type TwoFactorPurpose = (typeof TWO_FACTOR_PURPOSES)[number];

export interface TwoFactorMethodRecord {
  employeeId: string;
  secretEncrypted: string;
  confirmedAt: Date | null;
  /** Highest TOTP time-step already accepted, for replay protection. */
  lastUsedStep: number | null;
}

export interface RecoveryCodeRecord {
  id: string;
  employeeId: string;
  usedAt: Date | null;
}

export interface TwoFactorChallengeRecord {
  id: string;
  employeeId: string;
  purpose: TwoFactorPurpose;
  attempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
}

export interface NewTwoFactorChallenge {
  employeeId: string;
  purpose: TwoFactorPurpose;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
}

/** Result of a successful sign-in: the actor plus the raw bearer token to set as a cookie. */
export interface AuthenticatedStaff {
  actor: StaffActor;
  token: string;
  expiresAt: Date;
}

export function toStaffActor(employee: EmployeeAuthRecord, sessionId: string): StaffActor {
  return {
    employeeId: employee.id,
    employeeCode: employee.employeeCode,
    email: employee.email,
    fullName: employee.fullName,
    roleId: employee.roleId,
    roleName: employee.roleName,
    isSuperAdmin: employee.isSuperAdmin,
    permissions: employee.permissions,
    sessionId,
  };
}
