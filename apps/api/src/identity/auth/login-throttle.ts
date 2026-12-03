import type { Clock } from "../identity.ports.js";

/**
 * Process-local sliding-window limiter for sign-in attempts, applied per
 * identifier and per IP address. It is deliberately simple: Redis-backed
 * distributed limiting arrives with the notification/rate-limit foundation
 * (P2-08), which must also cover other public endpoints. Until then a single
 * API instance is assumed, and the per-account lockout in the database is the
 * backstop when several instances run.
 */
export class LoginThrottle {
  private readonly hits = new Map<string, number[]>();
  private readonly windowMs: number;

  constructor(
    private readonly limitPerWindow: number,
    private readonly clock: Clock,
    windowMs = 60_000,
  ) {
    this.windowMs = windowMs;
  }

  /**
   * Records one attempt against every key when all keys are under the limit.
   * Returns false (and records nothing) when any key is already at the limit.
   */
  consume(keys: readonly string[]): boolean {
    const now = this.clock.now().getTime();
    for (const key of keys) {
      this.prune(key, now);
    }
    const blocked = keys.some((key) => (this.hits.get(key)?.length ?? 0) >= this.limitPerWindow);
    if (blocked) return false;

    for (const key of keys) {
      const existing = this.hits.get(key);
      if (existing) existing.push(now);
      else this.hits.set(key, [now]);
    }
    return true;
  }

  /** Drops empty buckets so a long-lived process does not grow without bound. */
  private prune(key: string, now: number): void {
    const existing = this.hits.get(key);
    if (!existing) return;
    const kept = existing.filter((timestamp) => now - timestamp < this.windowMs);
    if (kept.length === 0) this.hits.delete(key);
    else this.hits.set(key, kept);
  }
}
