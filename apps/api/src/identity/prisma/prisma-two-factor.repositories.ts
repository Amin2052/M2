import { Injectable } from "@nestjs/common";

import { PrismaService } from "../../prisma/prisma.service.js";
import { TwoFactorChallengeRepository, TwoFactorRepository } from "../identity.ports.js";
import type {
  NewTwoFactorChallenge,
  RecoveryCodeRecord,
  TwoFactorChallengeRecord,
  TwoFactorMethodRecord,
  TwoFactorPurpose,
} from "../identity.types.js";

@Injectable()
export class PrismaTwoFactorRepository extends TwoFactorRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findMethod(employeeId: string): Promise<TwoFactorMethodRecord | null> {
    const row = await this.prisma.twoFactorMethod.findUnique({
      where: { employeeId_type: { employeeId, type: "TOTP" } },
    });
    if (!row) return null;

    return {
      employeeId: row.employeeId,
      secretEncrypted: row.secretEncrypted,
      confirmedAt: row.confirmedAt,
      lastUsedStep: row.lastUsedStep,
    };
  }

  async savePendingMethod(employeeId: string, secretEncrypted: string): Promise<void> {
    await this.prisma.twoFactorMethod.upsert({
      where: { employeeId_type: { employeeId, type: "TOTP" } },
      create: { employeeId, type: "TOTP", secretEncrypted },
      update: { secretEncrypted, confirmedAt: null, lastUsedStep: null, lastUsedAt: null },
    });
  }

  async confirmMethod(employeeId: string, at: Date): Promise<void> {
    await this.prisma.twoFactorMethod.update({
      where: { employeeId_type: { employeeId, type: "TOTP" } },
      data: { confirmedAt: at },
    });
  }

  async recordCodeUsed(employeeId: string, step: number | null, at: Date): Promise<void> {
    await this.prisma.twoFactorMethod.update({
      where: { employeeId_type: { employeeId, type: "TOTP" } },
      data: step === null ? { lastUsedAt: at } : { lastUsedAt: at, lastUsedStep: step },
    });
  }

  async deleteMethod(employeeId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.twoFactorMethod.deleteMany({ where: { employeeId } }),
      this.prisma.twoFactorRecoveryCode.deleteMany({ where: { employeeId } }),
    ]);
  }

  async replaceRecoveryCodes(employeeId: string, codeHashes: string[], at: Date): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.twoFactorRecoveryCode.deleteMany({ where: { employeeId } }),
      this.prisma.twoFactorRecoveryCode.createMany({
        data: codeHashes.map((codeHash) => ({ employeeId, codeHash, createdAt: at })),
      }),
    ]);
  }

  async consumeRecoveryCode(employeeId: string, codeHash: string, at: Date): Promise<boolean> {
    const result = await this.prisma.twoFactorRecoveryCode.updateMany({
      where: { employeeId, codeHash, usedAt: null },
      data: { usedAt: at },
    });
    return result.count > 0;
  }

  async listRecoveryCodes(employeeId: string): Promise<RecoveryCodeRecord[]> {
    const rows = await this.prisma.twoFactorRecoveryCode.findMany({
      where: { employeeId },
      select: { id: true, employeeId: true, usedAt: true },
    });
    return rows;
  }
}

@Injectable()
export class PrismaTwoFactorChallengeRepository extends TwoFactorChallengeRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(challenge: NewTwoFactorChallenge): Promise<TwoFactorChallengeRecord> {
    const row = await this.prisma.twoFactorChallenge.create({ data: challenge });
    return toChallengeRecord(row);
  }

  async findByTokenHash(tokenHash: string): Promise<TwoFactorChallengeRecord | null> {
    const row = await this.prisma.twoFactorChallenge.findUnique({ where: { tokenHash } });
    return row ? toChallengeRecord(row) : null;
  }

  async consume(id: string, at: Date): Promise<void> {
    await this.prisma.twoFactorChallenge.updateMany({
      where: { id, consumedAt: null },
      data: { consumedAt: at },
    });
  }

  async registerFailure(
    id: string,
    at: Date,
    maxAttempts: number,
  ): Promise<{ attempts: number; consumed: boolean }> {
    // Atomic: concurrent wrong codes cannot lose an attempt, and the challenge is
    // burned in the same write that reaches the limit.
    const rows = await this.prisma.$queryRaw<Array<{ attempts: number; consumed_at: Date | null }>>`
      WITH "current" AS (
        SELECT "id", "attempts" FROM "two_factor_challenges" WHERE "id" = ${id}::uuid
      )
      UPDATE "two_factor_challenges" AS "challenge"
      SET "attempts" = "current"."attempts" + 1,
          "consumed_at" = CASE
            WHEN "current"."attempts" + 1 >= ${maxAttempts} THEN ${at}::timestamp(3)
            ELSE "challenge"."consumed_at"
          END
      FROM "current"
      WHERE "challenge"."id" = "current"."id"
      RETURNING "challenge"."attempts", "challenge"."consumed_at"
    `;

    const [row] = rows;
    if (!row) throw new Error(`Challenge ${id} disappeared while recording a failure`);
    return { attempts: row.attempts, consumed: row.consumed_at !== null };
  }
}

function toChallengeRecord(row: {
  id: string;
  employeeId: string;
  purpose: TwoFactorPurpose;
  attempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
}): TwoFactorChallengeRecord {
  return {
    id: row.id,
    employeeId: row.employeeId,
    purpose: row.purpose,
    attempts: row.attempts,
    expiresAt: row.expiresAt,
    consumedAt: row.consumedAt,
  };
}
