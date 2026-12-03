import type { Pool } from "pg";

export interface ClaimedEvent {
  id: string;
  topic: string;
  payload: unknown;
  attempts: number;
}

/**
 * The worker's view of `outbox_events`. It uses plain parameterised SQL rather
 * than the Prisma client: the worker touches three tables, and sharing the API's
 * generated client would tie two deployables to one build.
 *
 * Retries and dead letters live in this ledger, not in the queue, so there is
 * exactly one record of what happened to every event.
 */
export class OutboxRepository {
  constructor(
    private readonly pool: Pool,
    private readonly maxAttempts: number,
  ) {}

  /** Reserves up to `limit` due rows. `SKIP LOCKED` lets several workers run. */
  async claim(limit: number): Promise<ClaimedEvent[]> {
    const { rows } = await this.pool.query<ClaimedEvent>(
      `UPDATE outbox_events
          SET status = 'PROCESSING',
              locked_at = now(),
              attempts = attempts + 1,
              updated_at = now()
        WHERE id IN (
          SELECT id
            FROM outbox_events
           WHERE status IN ('PENDING', 'FAILED')
             AND available_at <= now()
           ORDER BY available_at ASC
           LIMIT $1
           FOR UPDATE SKIP LOCKED
        )
        RETURNING id, topic, payload, attempts`,
      [limit],
    );
    return rows;
  }

  /**
   * Clears the payload once delivered. A one-time code or reset link should not
   * sit in the database after it has been sent.
   */
  async markProcessed(id: string): Promise<void> {
    await this.pool.query(
      `UPDATE outbox_events
          SET status = 'PROCESSED',
              processed_at = now(),
              payload = '{"redacted":true}'::jsonb,
              last_error = NULL,
              updated_at = now()
        WHERE id = $1`,
      [id],
    );
  }

  /** Backs off exponentially; the last attempt marks the row DEAD. */
  async markFailed(id: string, error: string): Promise<void> {
    await this.pool.query(
      `UPDATE outbox_events
          SET status = CASE WHEN attempts >= $2 THEN 'DEAD' ELSE 'FAILED' END,
              last_error = left($3, 1000),
              available_at = now() + (interval '1 second' * (30 * power(2, greatest(attempts - 1, 0)))),
              locked_at = NULL,
              updated_at = now()
        WHERE id = $1`,
      [id, this.maxAttempts, error],
    );
  }

  /** Returns rows abandoned mid-flight by a crashed worker back to the queue. */
  async requeueStale(olderThanSeconds: number): Promise<number> {
    const { rowCount } = await this.pool.query(
      `UPDATE outbox_events
          SET status = 'FAILED',
              locked_at = NULL,
              last_error = COALESCE(last_error, 'Worker stopped before finishing this event'),
              updated_at = now()
        WHERE status = 'PROCESSING'
          AND locked_at < now() - (interval '1 second' * $1)`,
      [olderThanSeconds],
    );
    return rowCount ?? 0;
  }

  async countByStatus(status: string): Promise<number> {
    const { rows } = await this.pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM outbox_events WHERE status = $1`,
      [status],
    );
    return Number(rows[0]?.count ?? 0);
  }
}
