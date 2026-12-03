import { Injectable, Logger } from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service.js";
import type { AuditEventInput, AuditEventRecord, AuditQuery } from "./audit.types.js";

const SENSITIVE_KEY = /password|passphrase|secret|token|code|hash|authorization|cookie|otp/i;
const REDACTED = "[redacted]";
const MAX_STRING = 2_000;

/**
 * Writes and reads the audit trail.
 *
 * Writing never throws: a failure to record must not turn a successful sign-in
 * into an error for the user, so it is logged loudly under the same process and
 * the operation continues. The database trigger, not this service, is what makes
 * the table append-only.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger("AuditService");

  constructor(private readonly prisma: PrismaService) {}

  async record(event: AuditEventInput): Promise<void> {
    try {
      await this.prisma.auditEvent.create({
        data: {
          actorType: event.actorType,
          actorId: event.actorId,
          actorLabel: event.actorLabel.slice(0, 200),
          action: event.action.slice(0, 120),
          entityType: event.entityType.slice(0, 60),
          entityId: event.entityId ?? null,
          summary: event.summary.slice(0, MAX_STRING),
          metadata: (redact(event.metadata ?? {}) ?? {}) as object,
          before: redact(event.before) as object | undefined,
          after: redact(event.after) as object | undefined,
          ipAddress: event.ipAddress ?? null,
          sessionId: event.sessionId ?? null,
          correlationId: event.correlationId ?? null,
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to record audit event ${event.action}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  /** Convenience for the many call sites that audit a staff member's action. */
  async recordStaffAction(
    staff: { employeeId: string; employeeCode: string; email: string; sessionId?: string },
    event: Omit<AuditEventInput, "actorType" | "actorId" | "actorLabel">,
  ): Promise<void> {
    await this.record({
      ...event,
      actorType: "STAFF",
      actorId: staff.employeeId,
      actorLabel: `${staff.employeeCode} <${staff.email}>`,
      sessionId: event.sessionId ?? staff.sessionId ?? null,
    });
  }

  async list(
    query: AuditQuery,
  ): Promise<{ items: AuditEventRecord[]; nextCursor: string | null }> {
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;

    const rows = await this.prisma.auditEvent.findMany({
      where: {
        ...(query.action ? { action: query.action } : {}),
        ...(query.entityType ? { entityType: query.entityType } : {}),
        ...(query.entityId ? { entityId: query.entityId } : {}),
        ...(query.actorId ? { actorId: query.actorId } : {}),
        ...(cursor
          ? {
              OR: [
                { occurredAt: { lt: cursor.occurredAt } },
                { occurredAt: cursor.occurredAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
    });

    const page = rows.slice(0, query.limit);
    const last = page.at(-1);

    return {
      items: page.map((row) => ({
        id: row.id,
        occurredAt: row.occurredAt,
        actorType: row.actorType,
        actorId: row.actorId,
        actorLabel: row.actorLabel,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        summary: row.summary,
        metadata: (row.metadata ?? {}) as Record<string, unknown>,
        ipAddress: row.ipAddress,
        sessionId: row.sessionId,
      })),
      nextCursor:
        rows.length > query.limit && last
          ? encodeCursor({ occurredAt: last.occurredAt, id: last.id })
          : null,
    };
  }
}

export function encodeCursor(value: { occurredAt: Date; id: string }): string {
  return Buffer.from(`${value.occurredAt.toISOString()}|${value.id}`, "utf8").toString("base64url");
}

export function decodeCursor(cursor: string): { occurredAt: Date; id: string } | null {
  try {
    const [iso, id] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
    if (!iso || !id) return null;
    const occurredAt = new Date(iso);
    if (Number.isNaN(occurredAt.getTime())) return null;
    return { occurredAt, id };
  } catch {
    return null;
  }
}

/**
 * Deep-copies the value with anything that looks like a credential replaced.
 * Audit rows are read by many people, so they must not become a second copy of
 * the secrets the rest of the system keeps out of the database.
 */
export function redact(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 6) return "[truncated]";

  if (typeof value === "string") {
    return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.toISOString();

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((entry) => redact(entry, depth + 1));
  }

  if (typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      result[key] = SENSITIVE_KEY.test(key) ? REDACTED : redact(entry, depth + 1);
    }
    return result;
  }

  return String(value);
}
