import type { RateLimitClock, RateLimitRequest, RateLimiter } from "./rate-limit.types.js";

/**
 * Process-local sliding window.
 *
 * Used for unit tests and as the degraded mode when Redis is unreachable (see
 * `RedisRateLimiter`). It only protects one process, which is why the API uses
 * the Redis limiter whenever `REDIS_URL` is configured.
 */
export class InMemoryRateLimiter implements RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly clock: RateLimitClock) {}

  async consume({ keys, limit, windowMs }: RateLimitRequest): Promise<boolean> {
    const now = this.clock.now().getTime();

    for (const key of keys) this.prune(key, now, windowMs);

    if (keys.some((key) => (this.hits.get(key)?.length ?? 0) >= limit)) return false;

    for (const key of keys) {
      const existing = this.hits.get(key);
      if (existing) existing.push(now);
      else this.hits.set(key, [now]);
    }
    return true;
  }

  /** Drops empty buckets so a long-lived process does not grow without bound. */
  private prune(key: string, now: number, windowMs: number): void {
    const existing = this.hits.get(key);
    if (!existing) return;
    const kept = existing.filter((timestamp) => now - timestamp < windowMs);
    if (kept.length === 0) this.hits.delete(key);
    else this.hits.set(key, kept);
  }
}
