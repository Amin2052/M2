import { Injectable, Logger } from "@nestjs/common";
import type {
  StaffActor,
  StockBulkResult,
  StockLevelSummary,
  StockMovementSummary,
  StockReconciliationReport,
} from "@bd/contracts";
import type {
  ReservationReleaseInput,
  StockAdjustInput,
  StockListQuery,
  StockMovementQuery,
} from "@bd/validation";

import { AUDIT_ACTIONS } from "../audit/audit.types.js";
import { AuditService } from "../audit/audit.service.js";
import type { Prisma } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { InventoryAlertsService } from "./inventory-alerts.service.js";
import {
  available,
  parseStockCsv,
  planSetOnHand,
  reconciliationProblems,
  stockStatus,
  type StockSnapshot,
} from "./inventory.domain.js";
import {
  insufficientStock,
  inventoryConflict,
  inventoryNotFound,
  invalidStockInput,
} from "./inventory.errors.js";
import { decodeAdminCursor, encodeAdminCursor } from "../catalog/catalog.admin.service.js";

interface BalanceRow {
  on_hand: number;
  reserved: number;
}

/** A balance row that also carries the threshold alerts compare against. */
interface LevelBalanceRow extends BalanceRow {
  low_stock_threshold: number;
}

interface LevelRow {
  id: string;
  variant_id: string;
  on_hand: number;
  reserved: number;
  low_stock_threshold: number;
  updated_at: Date;
  sku: string;
  product_id: string | null;
  product_name: string | null;
}

interface ReservationRow {
  id: string;
  variant_id: string;
  quantity: number;
}

interface ReconcileRow {
  variant_id: string;
  on_hand: number;
  reserved: number;
  movement_total: number;
  active_reserved: number;
}

/**
 * Inventory writes.
 *
 * Every balance change is a single conditional `UPDATE` that carries the
 * invariant in its `WHERE` clause, so two concurrent callers cannot both pass a
 * separate read-then-write check. The affected-row count is the decision: zero
 * rows means the stock was not there, and the caller gets a 409 instead of a
 * negative balance.
 */
@Injectable()
export class InventoryService {
  private readonly logger = new Logger("InventoryService");

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly alerts: InventoryAlertsService,
  ) {}

  // --- Reads ----------------------------------------------------------------

  async listLevels(query: StockListQuery): Promise<{
    items: StockLevelSummary[];
    nextCursor: string | null;
  }> {
    const cursor = decodeAdminCursor(query.cursor);
    const lowStockOnly = query.lowStockOnly === "true";
    const q = query.q ?? null;

    const rows = await this.prisma.$queryRaw<LevelRow[]>`
      SELECT sl.id,
             sl.variant_id,
             sl.on_hand,
             sl.reserved,
             sl.low_stock_threshold,
             sl.updated_at,
             v.sku,
             v.product_id,
             pt.name AS product_name
      FROM stock_levels sl
      JOIN product_variants v ON v.id = sl.variant_id
      LEFT JOIN product_translations pt
             ON pt.product_id = v.product_id AND pt.locale = ${query.locale}::"Locale"
      WHERE (${q}::text IS NULL
             OR v.sku ILIKE '%' || ${q} || '%'
             OR pt.name ILIKE '%' || ${q} || '%')
        AND (${lowStockOnly}::boolean IS FALSE
             OR sl.on_hand - sl.reserved <= sl.low_stock_threshold)
        AND (${cursor?.id ?? null}::uuid IS NULL
             OR (sl.updated_at, sl.id) < (${cursor?.updatedAt ?? null}::timestamp, ${cursor?.id ?? null}::uuid))
      ORDER BY sl.updated_at DESC, sl.id DESC
      LIMIT ${query.limit + 1}
    `;

    const page = rows.slice(0, query.limit);
    const last = page.at(-1);

    return {
      items: page.map((row) => this.toSummary(row)),
      nextCursor:
        rows.length > query.limit && last
          ? encodeAdminCursor({ updatedAt: last.updated_at, id: last.id })
          : null,
    };
  }

  async getLevel(variantId: string): Promise<StockLevelSummary> {
    const rows = await this.prisma.$queryRaw<LevelRow[]>`
      SELECT sl.id,
             sl.variant_id,
             sl.on_hand,
             sl.reserved,
             sl.low_stock_threshold,
             sl.updated_at,
             v.sku,
             v.product_id,
             pt.name AS product_name
      FROM stock_levels sl
      JOIN product_variants v ON v.id = sl.variant_id
      LEFT JOIN product_translations pt ON pt.product_id = v.product_id AND pt.locale = 'en'
      WHERE sl.variant_id = ${variantId}::uuid
    `;
    const row = rows[0];
    if (row) return this.toSummary(row);

    // A variant that has never been stocked has no row yet; report zeros rather
    // than 404 so the admin can set its first quantity.
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: variantId },
      include: { product: { include: { translations: { where: { locale: "en" } } } } },
    });
    if (!variant) throw inventoryNotFound("Variant");
    return {
      variantId,
      sku: variant.sku,
      productId: variant.product.id,
      productName: variant.product.translations[0]?.name ?? "",
      onHand: 0,
      reserved: 0,
      available: 0,
      lowStockThreshold: 5,
      status: "OUT_OF_STOCK",
      updatedAt: variant.updatedAt.toISOString(),
    };
  }

  async listMovements(query: StockMovementQuery): Promise<{
    items: StockMovementSummary[];
    nextCursor: string | null;
  }> {
    const cursor = decodeAdminCursor(query.cursor);
    const rows = await this.prisma.stockMovement.findMany({
      where: {
        ...(query.variantId ? { variantId: query.variantId } : {}),
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.updatedAt } },
                { createdAt: cursor.updatedAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      include: { variant: { select: { sku: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
    });

    const page = rows.slice(0, query.limit);
    const last = page.at(-1);

    return {
      items: page.map((row) => ({
        id: row.id,
        variantId: row.variantId,
        sku: row.variant.sku,
        type: row.type as StockMovementSummary["type"],
        quantityDelta: row.quantityDelta,
        onHandBefore: row.onHandBefore,
        onHandAfter: row.onHandAfter,
        reservedBefore: row.reservedBefore,
        reservedAfter: row.reservedAfter,
        reason: row.reason,
        reference: row.reference,
        createdAt: row.createdAt.toISOString(),
      })),
      nextCursor:
        rows.length > query.limit && last
          ? encodeAdminCursor({ updatedAt: last.createdAt, id: last.id })
          : null,
    };
  }

  // --- Writes ---------------------------------------------------------------

  async adjust(
    actor: StaffActor,
    variantId: string,
    input: StockAdjustInput,
  ): Promise<{ variantId: string; onHand: number; reserved: number }> {
    const outcome = await this.prisma.$transaction(async (tx) => {
      await this.ensureLevel(tx, variantId);

      const rows = await tx.$queryRaw<LevelBalanceRow[]>`
        UPDATE stock_levels
           SET on_hand = on_hand + ${input.delta}, updated_at = now()
         WHERE variant_id = ${variantId}::uuid
           AND on_hand + ${input.delta} >= reserved
           AND on_hand + ${input.delta} >= 0
        RETURNING on_hand, reserved, low_stock_threshold
      `;
      const after = rows[0];
      if (!after) return null;

      const before: StockSnapshot = {
        onHand: after.on_hand - input.delta,
        reserved: after.reserved,
      };
      const movement = await tx.stockMovement.create({
        data: {
          variantId,
          type: input.delta > 0 ? "INITIAL_IMPORT" : "ADMIN_ADJUSTMENT",
          quantityDelta: input.delta,
          onHandBefore: before.onHand,
          onHandAfter: after.on_hand,
          reservedBefore: before.reserved,
          reservedAfter: after.reserved,
          reason: input.reason,
          reference: input.reference ?? null,
          actorId: actor.employeeId,
        },
      });
      return { after, before, movementId: movement.id };
    });

    if (!outcome) {
      throw insufficientStock(
        "That adjustment would leave less stock than open orders have reserved.",
        "BELOW_RESERVED",
      );
    }

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.inventoryAdjusted,
      entityType: "stock_level",
      entityId: variantId,
      summary: `Stock ${input.delta > 0 ? "+" : ""}${input.delta} (${input.reason})`,
      before: { onHand: outcome.before.onHand, reserved: outcome.before.reserved },
      after: { onHand: outcome.after.on_hand, reserved: outcome.after.reserved },
      metadata: { variantId, reference: input.reference ?? null, movementId: outcome.movementId },
    });

    // After the commit: a failed alert or message must not undo the adjustment.
    await this.alerts.afterChange(
      variantId,
      outcome.before,
      { onHand: outcome.after.on_hand, reserved: outcome.after.reserved },
      outcome.after.low_stock_threshold,
    );

    return {
      variantId,
      onHand: outcome.after.on_hand,
      reserved: outcome.after.reserved,
    };
  }

  /**
   * CSV import of absolute quantities ("what the shelf actually holds").
   *
   * Rows are applied one at a time and a failing row does not abort the file:
   * the operator gets back every line that was refused and why, which is the only
   * useful answer when 900 of 1000 rows are fine.
   */
  async bulkSet(actor: StaffActor, csv: string): Promise<StockBulkResult> {
    const parsed = parseStockCsv(csv);
    const failures: StockBulkResult["failures"] = parsed.errors.map((error) => ({
      line: error.line,
      sku: "",
      message: error.message,
    }));
    let updated = 0;

    for (const row of parsed.rows) {
      try {
        await this.setAbsolute(actor, row.sku, row.quantity);
        updated += 1;
      } catch (error) {
        failures.push({
          line: row.line,
          sku: row.sku,
          message: error instanceof Error ? error.message : "Unknown failure",
        });
      }
    }

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.inventoryBulkUpdated,
      entityType: "stock_level",
      summary: `Bulk stock update: ${updated} updated, ${failures.length} refused`,
      metadata: { updated, refused: failures.length },
    });

    if (updated > 0) this.logger.log(`Bulk stock update applied ${updated} row(s)`);
    return { updated, failures };
  }

  /**
   * Reservation primitives used by checkout (Phase 5). Kept here so the atomic
   * rule has exactly one implementation.
   */
  async reserve(input: {
    variantId: string;
    quantity: number;
    orderItemId?: string;
    expiresAt: Date;
    reference?: string;
  }): Promise<{ id: string; variantId: string; quantity: number; expiresAt: string }> {
    if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
      throw invalidStockInput("Quantity must be a positive whole number.", "quantity");
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        await this.ensureLevel(tx, input.variantId);
        const rows = await tx.$queryRaw<BalanceRow[]>`
          UPDATE stock_levels
             SET reserved = reserved + ${input.quantity}, updated_at = now()
           WHERE variant_id = ${input.variantId}::uuid
             AND on_hand - reserved >= ${input.quantity}
          RETURNING on_hand, reserved
        `;
        if (!rows[0]) return null;
        return tx.stockReservation.create({
          data: {
            variantId: input.variantId,
            orderItemId: input.orderItemId ?? null,
            quantity: input.quantity,
            expiresAt: input.expiresAt,
            reference: input.reference ?? null,
          },
        });
      });

      if (!created) {
        throw insufficientStock("Not enough stock is available to reserve this quantity.");
      }
      return {
        id: created.id,
        variantId: created.variantId,
        quantity: created.quantity,
        expiresAt: created.expiresAt.toISOString(),
      };
    } catch (error) {
      if ((error as { code?: string }).code === "P2002") {
        throw inventoryConflict(
          "DUPLICATE_RESERVATION",
          "This order item already holds a stock reservation.",
        );
      }
      throw error;
    }
  }

  /** Release or expire a reservation; the quantity returns to availability. */
  async resolveReservation(
    actor: StaffActor,
    id: string,
    status: "RELEASED" | "EXPIRED",
    note?: string,
  ): Promise<{ id: string; status: string }> {
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<ReservationRow[]>`
        UPDATE stock_reservations
           SET status = ${status}::"StockReservationStatus", resolved_at = now()
         WHERE id = ${id}::uuid AND status = 'ACTIVE'
        RETURNING id, variant_id, quantity
      `;
      const reservation = rows[0];
      if (!reservation) {
        throw inventoryConflict(
          "RESERVATION_NOT_ACTIVE",
          "That reservation is no longer active, so it cannot be released again.",
        );
      }
      const released = await tx.$queryRaw<BalanceRow[]>`
        UPDATE stock_levels
           SET reserved = reserved - ${reservation.quantity}, updated_at = now()
         WHERE variant_id = ${reservation.variant_id}::uuid
           AND reserved >= ${reservation.quantity}
        RETURNING on_hand, reserved
      `;
      if (!released[0]) {
        throw inventoryConflict(
          "RESERVATION_MISMATCH",
          "The stock row does not hold that quantity as reserved; run the reconciliation report.",
        );
      }
    });

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.inventoryReservationReleased,
      entityType: "stock_reservation",
      entityId: id,
      summary: `Reservation ${status.toLowerCase()}`,
      metadata: { status, note: note ?? null },
    });

    return { id, status };
  }

  /**
   * Shipment: the reservation is consumed and the goods leave the pool in one
   * transaction, with a `SALE` movement recording the deduction.
   */
  async consumeReservation(
    actor: StaffActor,
    id: string,
    reference?: string,
  ): Promise<{ id: string; variantId: string; quantity: number }> {
    const result = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<ReservationRow[]>`
        UPDATE stock_reservations
           SET status = 'CONSUMED', resolved_at = now()
         WHERE id = ${id}::uuid AND status = 'ACTIVE'
        RETURNING id, variant_id, quantity
      `;
      const reservation = rows[0];
      if (!reservation) {
        throw inventoryConflict(
          "RESERVATION_NOT_ACTIVE",
          "That reservation is no longer active, so it cannot be shipped.",
        );
      }

      const levelRows = await tx.$queryRaw<LevelBalanceRow[]>`
        UPDATE stock_levels
           SET on_hand = on_hand - ${reservation.quantity},
               reserved = reserved - ${reservation.quantity},
               updated_at = now()
         WHERE variant_id = ${reservation.variant_id}::uuid
           AND on_hand >= ${reservation.quantity}
           AND reserved >= ${reservation.quantity}
        RETURNING on_hand, reserved, low_stock_threshold
      `;
      const after = levelRows[0];
      if (!after) {
        throw inventoryConflict(
          "RESERVATION_MISMATCH",
          "The stock row no longer holds that quantity; run the reconciliation report.",
        );
      }

      await tx.stockMovement.create({
        data: {
          variantId: reservation.variant_id,
          type: "SALE",
          quantityDelta: -reservation.quantity,
          onHandBefore: after.on_hand + reservation.quantity,
          onHandAfter: after.on_hand,
          reservedBefore: after.reserved + reservation.quantity,
          reservedAfter: after.reserved,
          reason: "Order shipment",
          reference: reference ?? reservation.id,
          actorId: actor.employeeId,
        },
      });

      return {
        id: reservation.id,
        variantId: reservation.variant_id,
        quantity: reservation.quantity,
        transition: {
          before: {
            onHand: after.on_hand + reservation.quantity,
            reserved: after.reserved + reservation.quantity,
          },
          after: { onHand: after.on_hand, reserved: after.reserved },
          threshold: after.low_stock_threshold,
        },
      };
    });

    await this.alerts.afterChange(
      result.variantId,
      result.transition.before,
      result.transition.after,
      result.transition.threshold,
    );

    return { id: result.id, variantId: result.variantId, quantity: result.quantity };
  }

  /** Scheduled job: hand back stock for reservations whose order never completed. */
  async releaseExpired(now = new Date()): Promise<{ released: number }> {
    const expired = await this.prisma.stockReservation.findMany({
      where: { status: "ACTIVE", expiresAt: { lt: now } },
      select: { id: true },
      take: 500,
    });
    let released = 0;
    for (const reservation of expired) {
      try {
        await this.prisma.$transaction(async (tx) => {
          const rows = await tx.$queryRaw<ReservationRow[]>`
            UPDATE stock_reservations
               SET status = 'EXPIRED', resolved_at = now()
             WHERE id = ${reservation.id}::uuid AND status = 'ACTIVE'
            RETURNING id, variant_id, quantity
          `;
          const row = rows[0];
          if (!row) return;
          await tx.$queryRaw`
            UPDATE stock_levels
               SET reserved = reserved - ${row.quantity}, updated_at = now()
             WHERE variant_id = ${row.variant_id}::uuid
               AND reserved >= ${row.quantity}
          `;
          released += 1;
        });
      } catch (error) {
        this.logger.error(
          `Could not expire reservation ${reservation.id}: ${(error as Error).message}`,
        );
      }
    }
    if (released > 0) this.logger.log(`Expired ${released} stock reservation(s)`);
    return { released };
  }

  /**
   * Nightly check: `on_hand` must equal the movement ledger and `reserved` must
   * equal the active reservations. Any mismatch means something wrote stock
   * outside this service.
   */
  async reconcile(): Promise<StockReconciliationReport> {
    const rows = await this.prisma.$queryRaw<ReconcileRow[]>`
      SELECT sl.variant_id,
             sl.on_hand,
             sl.reserved,
             COALESCE((
               SELECT SUM(m.quantity_delta)::int FROM stock_movements m
                WHERE m.variant_id = sl.variant_id
             ), 0) AS movement_total,
             COALESCE((
               SELECT SUM(r.quantity)::int FROM stock_reservations r
                WHERE r.variant_id = sl.variant_id AND r.status = 'ACTIVE'
             ), 0) AS active_reserved
      FROM stock_levels sl
    `;

    const problems: string[] = [];
    for (const row of rows) {
      problems.push(
        ...reconciliationProblems({
          variantId: row.variant_id,
          onHand: row.on_hand,
          reserved: row.reserved,
          movementTotal: row.movement_total,
          activeReserved: row.active_reserved,
        }),
      );
    }
    if (problems.length > 0) {
      this.logger.warn(`Stock reconciliation found ${problems.length} mismatch(es)`);
    }
    return { checked: rows.length, problems };
  }

  async setLowStockThreshold(
    actor: StaffActor,
    variantId: string,
    threshold: number,
  ): Promise<{ variantId: string; lowStockThreshold: number }> {
    await this.prisma.$transaction(async (tx) => {
      await this.ensureLevel(tx, variantId);
      await tx.stockLevel.update({
        where: { variantId },
        data: { lowStockThreshold: threshold },
      });
    });

    await this.audit.recordStaffAction(actor, {
      action: AUDIT_ACTIONS.inventoryThresholdChanged,
      entityType: "stock_level",
      entityId: variantId,
      summary: `Low-stock threshold set to ${threshold}`,
      after: { lowStockThreshold: threshold },
    });
    return { variantId, lowStockThreshold: threshold };
  }

  // --- Internals ------------------------------------------------------------

  /** Creates a zero row for a variant the first time anything touches its stock. */
  private async ensureLevel(tx: Prisma.TransactionClient, variantId: string): Promise<void> {
    const variant = await tx.productVariant.findUnique({
      where: { id: variantId },
      select: { id: true },
    });
    if (!variant) throw inventoryNotFound("Variant");

    await tx.$executeRaw`
      INSERT INTO stock_levels (id, variant_id, on_hand, reserved, low_stock_threshold, created_at, updated_at)
      VALUES (gen_random_uuid(), ${variantId}::uuid, 0, 0, 5, now(), now())
      ON CONFLICT (variant_id) DO NOTHING
    `;
  }

  private async setAbsolute(actor: StaffActor, sku: string, target: number): Promise<void> {
    const variant = await this.prisma.productVariant.findFirst({
      where: { sku: { equals: sku, mode: "insensitive" } },
      select: { id: true, sku: true },
    });
    if (!variant) throw inventoryNotFound(`Variant ${sku}`);

    const transition = await this.prisma.$transaction(async (tx) => {
      await this.ensureLevel(tx, variant.id);
      const currentRows = await tx.$queryRaw<LevelBalanceRow[]>`
        SELECT on_hand, reserved, low_stock_threshold
          FROM stock_levels WHERE variant_id = ${variant.id}::uuid
      `;
      const current = currentRows[0];
      if (!current) throw inventoryNotFound("Stock level");

      const plan = planSetOnHand({ onHand: current.on_hand, reserved: current.reserved }, target);
      if (!plan.ok) throw invalidStockInput(plan.problem.message, "csv");

      const delta = target - current.on_hand;
      if (delta === 0) return null;

      const rows = await tx.$queryRaw<BalanceRow[]>`
        UPDATE stock_levels
           SET on_hand = ${target}, updated_at = now()
         WHERE variant_id = ${variant.id}::uuid AND ${target} >= reserved
        RETURNING on_hand, reserved
      `;
      const after = rows[0];
      if (!after)
        throw inventoryConflict("BELOW_RESERVED", "That quantity is below open reservations.");

      await tx.stockMovement.create({
        data: {
          variantId: variant.id,
          type: delta > 0 ? "INITIAL_IMPORT" : "ADMIN_ADJUSTMENT",
          quantityDelta: delta,
          onHandBefore: current.on_hand,
          onHandAfter: after.on_hand,
          reservedBefore: current.reserved,
          reservedAfter: after.reserved,
          reason: "Bulk CSV quantity update",
          reference: "csv",
          actorId: actor.employeeId,
        },
      });

      return {
        before: { onHand: current.on_hand, reserved: current.reserved },
        after: { onHand: after.on_hand, reserved: after.reserved },
        threshold: current.low_stock_threshold,
      };
    });

    if (transition) {
      await this.alerts.afterChange(
        variant.id,
        transition.before,
        transition.after,
        transition.threshold,
      );
    }
  }

  private toSummary(row: LevelRow): StockLevelSummary {
    const level: StockSnapshot = { onHand: row.on_hand, reserved: row.reserved };
    return {
      variantId: row.variant_id,
      sku: row.sku,
      productId: row.product_id,
      productName: row.product_name ?? "",
      onHand: row.on_hand,
      reserved: row.reserved,
      available: available(level),
      lowStockThreshold: row.low_stock_threshold,
      status: stockStatus(level, row.low_stock_threshold),
      updatedAt: row.updated_at.toISOString(),
    };
  }
}

export type { ReservationReleaseInput };
