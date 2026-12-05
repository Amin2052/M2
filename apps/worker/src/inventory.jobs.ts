import type { Pool } from "pg";

export interface ReconciliationResult {
  checked: number;
  problems: string[];
}

/**
 * The worker's inventory maintenance (`TASKS.md` P4-06).
 *
 * It uses parameterised SQL rather than the API's Prisma client for the same
 * reason the outbox repository does: the worker is a separate deployable and
 * should not share the API's generated client.
 */
export class InventoryRepository {
  constructor(private readonly pool: Pool) {}

  /**
   * Expires due reservations and returns their quantity in one transaction.
   * `FOR UPDATE SKIP LOCKED` lets several workers run without double-expiring.
   */
  async releaseExpired(now: Date = new Date(), limit = 500): Promise<number> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query<{ variant_id: string; quantity: number }>(
        `UPDATE stock_reservations
            SET status = 'EXPIRED', resolved_at = now()
          WHERE id IN (
            SELECT id
              FROM stock_reservations
             WHERE status = 'ACTIVE'
               AND expires_at < $1
             ORDER BY expires_at ASC
             LIMIT $2
             FOR UPDATE SKIP LOCKED
          )
          RETURNING variant_id, quantity`,
        [now, limit],
      );

      const byVariant = new Map<string, number>();
      for (const row of rows) {
        byVariant.set(row.variant_id, (byVariant.get(row.variant_id) ?? 0) + row.quantity);
      }
      for (const [variantId, quantity] of byVariant) {
        const updated = await client.query(
          `UPDATE stock_levels
              SET reserved = reserved - $2, updated_at = now()
            WHERE variant_id = $1 AND reserved >= $2`,
          [variantId, quantity],
        );
        // The reservation is already expired, so leaving the balance untouched is
        // safer than forcing it negative; reconciliation reports the mismatch.
        if (updated.rowCount === 0) {
          console.error(
            JSON.stringify({
              level: "warn",
              service: "worker",
              message: "expired reservation but the stock row did not hold it",
              variantId,
              quantity,
            }),
          );
        }
      }

      await client.query("COMMIT");
      return rows.length;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  /** `on_hand` must equal the movement ledger; `reserved` the active reservations. */
  async reconcile(): Promise<ReconciliationResult> {
    const { rows } = await this.pool.query<{
      variant_id: string;
      on_hand: number;
      reserved: number;
      movement_total: number;
      active_reserved: number;
    }>(
      `SELECT sl.variant_id,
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
         FROM stock_levels sl`,
    );

    const problems: string[] = [];
    for (const row of rows) {
      if (row.on_hand !== row.movement_total) {
        problems.push(
          `${row.variant_id}: on_hand is ${row.on_hand} but movements add up to ${row.movement_total}.`,
        );
      }
      if (row.reserved !== row.active_reserved) {
        problems.push(
          `${row.variant_id}: reserved is ${row.reserved} but active reservations add up to ${row.active_reserved}.`,
        );
      }
    }
    return { checked: rows.length, problems };
  }
}

export interface InventorySchedulerOptions {
  releaseExpired: () => Promise<number>;
  reconcile: () => Promise<ReconciliationResult>;
  expiryIntervalMs: number;
  reconcileIntervalMs: number;
  log?: (level: "info" | "warn" | "error", message: string, detail?: unknown) => void;
}

function defaultLog(level: "info" | "warn" | "error", message: string, detail?: unknown): void {
  const line = JSON.stringify({
    level,
    service: "worker",
    message,
    ...(detail === undefined ? {} : { detail }),
    timestamp: new Date().toISOString(),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

/**
 * Runs the expiry pass often and the reconciliation pass rarely.
 *
 * One pass of each kind at a time: a slow reconciliation must not pile up behind
 * itself. A failing pass is logged and the timer continues, because a single bad
 * query should not stop reservation expiry.
 */
export class InventoryScheduler {
  private timers: NodeJS.Timeout[] = [];
  private readonly running = new Set<"expiry" | "reconcile">();

  constructor(private readonly options: InventorySchedulerOptions) {}

  start(): void {
    if (this.timers.length > 0) return;
    this.timers = [
      setInterval(() => void this.run("expiry"), this.options.expiryIntervalMs),
      setInterval(() => void this.run("reconcile"), this.options.reconcileIntervalMs),
    ];
    for (const timer of this.timers) timer.unref?.();
  }

  async stop(): Promise<void> {
    for (const timer of this.timers) clearInterval(timer);
    this.timers = [];
  }

  /** Exposed so a test or an operator can force one pass. */
  async run(kind: "expiry" | "reconcile"): Promise<number> {
    if (this.running.has(kind)) return 0;
    this.running.add(kind);
    try {
      if (kind === "expiry") {
        const released = await this.options.releaseExpired();
        if (released > 0) this.log("info", `expired ${released} stock reservation(s)`);
        return released;
      }
      const report = await this.options.reconcile();
      if (report.problems.length > 0) {
        this.log(
          "warn",
          `stock reconciliation found ${report.problems.length} mismatch(es)`,
          report.problems.slice(0, 20),
        );
      } else {
        this.log("info", `stock reconciliation checked ${report.checked} variant(s)`);
      }
      return report.checked;
    } catch (error) {
      this.log("error", `${kind} job failed`, {
        error: error instanceof Error ? error.message : String(error),
      });
      return 0;
    } finally {
      this.running.delete(kind);
    }
  }

  private log(level: "info" | "warn" | "error", message: string, detail?: unknown): void {
    (this.options.log ?? defaultLog)(level, message, detail);
  }
}
