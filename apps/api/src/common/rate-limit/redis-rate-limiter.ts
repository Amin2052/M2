import { Logger } from "@nestjs/common";

import { InMemoryRateLimiter } from "./in-memory-rate-limiter.js";
import type { RateLimitClock, RateLimitRequest, RateLimiter } from "./rate-limit.types.js";

/**
 * The slice of the Redis client this limiter needs, so tests can supply a fake
 * without a running server.
 */
export interface RedisEvalClient {
  eval(script: string, numKeys: number, ...args: (string | number)[]): Promise<unknown>;
  quit?(): Promise<unknown>;
}

/**
 * One atomic sliding window over several keys.
 *
 * `TIME` is read inside the script, so every API instance shares one clock and
 * a skewed container cannot widen or close the window. A blocked request adds
 * nothing; an allowed request appends one member per key and refreshes the TTL.
 */
const SLIDING_WINDOW_SCRIPT = `
local now = redis.call('TIME')
local ms = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
local limit = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local blocked = 0
for i = 1, #KEYS do
  redis.call('ZREMRANGEBYSCORE', KEYS[i], '-inf', ms - window)
  if redis.call('ZCARD', KEYS[i]) >= limit then
    blocked = 1
  end
end
if blocked == 0 then
  local member = ms .. ':' .. ARGV[3]
  for i = 1, #KEYS do
    redis.call('ZADD', KEYS[i], ms, member .. ':' .. i)
    redis.call('PEXPIRE', KEYS[i], window)
  end
end
return blocked
`;

export interface RedisRateLimiterOptions {
  keyPrefix?: string;
  logger?: Logger;
}

/**
 * Redis-backed limiter shared by every API instance.
 *
 * Failure policy: if Redis is unreachable the call falls back to the
 * process-local limiter rather than rejecting every sign-in. The database
 * per-account lockout remains the backstop, so an outage degrades protection
 * from "per cluster" to "per process" instead of removing it.
 */
export class RedisRateLimiter implements RateLimiter {
  private readonly logger: Logger;
  private readonly fallback: InMemoryRateLimiter;
  private readonly keyPrefix: string;
  private readonly memberPrefix = Math.random().toString(36).slice(2, 10);

  constructor(
    private readonly client: RedisEvalClient,
    clock: RateLimitClock,
    options: RedisRateLimiterOptions = {},
  ) {
    this.logger = options.logger ?? new Logger("RedisRateLimiter");
    this.keyPrefix = options.keyPrefix ?? "bd:rl:";
    this.fallback = new InMemoryRateLimiter(clock);
  }

  async consume(request: RateLimitRequest): Promise<boolean> {
    try {
      // The script answers 1 when any key is at its limit, 0 otherwise.
      const blocked = await this.evaluate(request);
      return Number(blocked) === 0;
    } catch (error) {
      this.logger.warn(
        `Redis rate limiting unavailable, falling back to this process: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return this.fallback.consume(request);
    }
  }

  close(): Promise<unknown> | undefined {
    return this.client.quit?.();
  }

  private evaluate({ keys, limit, windowMs }: RateLimitRequest): Promise<number> {
    const redisKeys = keys.map((key) => `${this.keyPrefix}${key}`);
    // A unique member per attempt, so two attempts in the same millisecond on the
    // same process do not collide and silently undercount.
    this.sequence += 1;
    const memberSeed = `${this.memberPrefix}:${this.sequence}`;
    return this.client.eval(
      SLIDING_WINDOW_SCRIPT,
      redisKeys.length,
      ...redisKeys,
      limit,
      windowMs,
      memberSeed,
    ) as Promise<number>;
  }

  private sequence = 0;
}
