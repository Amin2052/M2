import { Injectable } from "@nestjs/common";
import type { PermissionKey } from "@bd/contracts";

import { PrismaService } from "../../prisma/prisma.service.js";
import {
  EmployeeRepository,
  LoginAttemptRepository,
  SessionRepository,
} from "../identity.ports.js";
import type {
  EmployeeAuthRecord,
  LoginAttemptInput,
  NewSession,
  SessionRecord,
  SessionRevocationReason,
} from "../identity.types.js";

type EmployeeRow = {
  id: string;
  employeeCode: string;
  email: string;
  fullName: string;
  passwordHash: string;
  roleId: string;
  status: "ACTIVE" | "SUSPENDED" | "DISABLED";
  isSuperAdmin: boolean;
  twoFactorRequired: boolean;
  mustChangePassword: boolean;
  failedLoginCount: number;
  lockedUntil: Date | null;
};

type SessionRow = {
  id: string;
  employeeId: string;
  tokenHash: string;
  createdAt: Date;
  lastUsedAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  revokedReason: SessionRevocationReason | null;
};

@Injectable()
export class PrismaEmployeeRepository extends EmployeeRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findByIdentifier(identifier: string): Promise<EmployeeAuthRecord | null> {
    // `employee_code` and `email` are CITEXT columns, so this is case-insensitive
    // for both without normalising the input here.
    const row = await this.prisma.employee.findFirst({
      where: { OR: [{ employeeCode: identifier }, { email: identifier }] },
      include: { role: { select: { name: true } } },
    });
    return row ? this.toAuthRecord(row, row.role.name) : null;
  }

  async findById(id: string): Promise<EmployeeAuthRecord | null> {
    const row = await this.prisma.employee.findUnique({
      where: { id },
      include: { role: { select: { name: true } } },
    });
    return row ? this.toAuthRecord(row, row.role.name) : null;
  }

  async updatePasswordHash(id: string, passwordHash: string, at: Date): Promise<void> {
    await this.prisma.employee.update({
      where: { id },
      data: { passwordHash, passwordChangedAt: at, mustChangePassword: false },
    });
  }

  async recordSuccessfulLogin(id: string, at: Date): Promise<void> {
    await this.prisma.employee.update({
      where: { id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: at },
    });
  }

  async recordFailedLogin(
    id: string,
    at: Date,
    lockAfter: number,
    lockoutMinutes: number,
  ): Promise<{ failedLoginCount: number; lockedUntil: Date | null }> {
    const lockedUntil = new Date(at.getTime() + lockoutMinutes * 60_000);

    // One atomic statement: concurrent wrong guesses cannot lose a count, and
    // the lock is applied in the same write that reaches the threshold.
    const rows = await this.prisma.$queryRaw<
      Array<{ failed_login_count: number; locked_until: Date | null }>
    >`
      UPDATE "employees"
      SET "failed_login_count" = "failed_login_count" + 1,
          "locked_until" = CASE
            WHEN "failed_login_count" + 1 >= ${lockAfter} THEN ${lockedUntil}::timestamp(3)
            ELSE "locked_until"
          END,
          "updated_at" = ${at}::timestamp(3)
      WHERE "id" = ${id}::uuid
      RETURNING "failed_login_count", "locked_until"
    `;

    const [row] = rows;
    if (!row) throw new Error(`Employee ${id} disappeared while recording a failed login`);
    return { failedLoginCount: row.failed_login_count, lockedUntil: row.locked_until };
  }

  private async toAuthRecord(row: EmployeeRow, roleName: string): Promise<EmployeeAuthRecord> {
    const [permissionRows, confirmedFactorCount] = await Promise.all([
      this.prisma.rolePermission.findMany({
        where: { roleId: row.roleId },
        select: { permissionKey: true },
      }),
      this.prisma.twoFactorMethod.count({
        where: { employeeId: row.id, confirmedAt: { not: null } },
      }),
    ]);

    return {
      id: row.id,
      employeeCode: row.employeeCode,
      email: row.email,
      fullName: row.fullName,
      passwordHash: row.passwordHash,
      roleId: row.roleId,
      roleName,
      status: row.status,
      isSuperAdmin: row.isSuperAdmin,
      twoFactorRequired: row.twoFactorRequired,
      mustChangePassword: row.mustChangePassword,
      failedLoginCount: row.failedLoginCount,
      lockedUntil: row.lockedUntil,
      hasConfirmedTwoFactor: confirmedFactorCount > 0,
      permissions: permissionRows.map((permission) => permission.permissionKey as PermissionKey),
    };
  }
}

@Injectable()
export class PrismaSessionRepository extends SessionRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(session: NewSession): Promise<SessionRecord> {
    const row = await this.prisma.session.create({ data: session });
    return toSessionRecord(row);
  }

  async findByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    const row = await this.prisma.session.findUnique({ where: { tokenHash } });
    return row ? toSessionRecord(row) : null;
  }

  async touch(id: string, at: Date): Promise<void> {
    await this.prisma.session.update({ where: { id }, data: { lastUsedAt: at } });
  }

  async revoke(id: string, at: Date, reason: SessionRevocationReason): Promise<void> {
    await this.prisma.session.update({
      where: { id },
      data: { revokedAt: at, revokedReason: reason },
    });
  }

  async revokeAllForEmployee(
    employeeId: string,
    at: Date,
    reason: SessionRevocationReason,
  ): Promise<number> {
    const result = await this.prisma.session.updateMany({
      where: { employeeId, revokedAt: null },
      data: { revokedAt: at, revokedReason: reason },
    });
    return result.count;
  }
}

@Injectable()
export class PrismaLoginAttemptRepository extends LoginAttemptRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async record(attempt: LoginAttemptInput): Promise<void> {
    await this.prisma.loginAttempt.create({ data: attempt });
  }
}

function toSessionRecord(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    employeeId: row.employeeId,
    tokenHash: row.tokenHash,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    revokedReason: row.revokedReason,
  };
}
