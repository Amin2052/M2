import { Global, Inject, Logger, Module, OnApplicationShutdown, Optional } from "@nestjs/common";
import Redis from "ioredis";

import { ENV } from "../../config/env.provider.js";
import type { AppEnv } from "../../config/env.js";
import { InMemoryRateLimiter } from "./in-memory-rate-limiter.js";
import { RedisRateLimiter } from "./redis-rate-limiter.js";
import { RATE_LIMITER, type RateLimiter } from "./rate-limit.types.js";

const WINDOW_CLOCK = { now: (): Date => new Date() };

/**
 * Provides the one rate limiter the process uses.
 *
 * Redis is used whenever `REDIS_URL` is set, so the limit is shared by every API
 * instance. Without it the process falls back to a local sliding window and says
 * so at startup, which keeps development and tests free of infrastructure.
 */
@Global()
@Module({
  providers: [
    {
      provide: RATE_LIMITER,
      inject: [ENV],
      useFactory: (env: AppEnv): RateLimiter => {
        const logger = new Logger("RateLimit");

        if (!env.REDIS_URL) {
          if (env.NODE_ENV === "production") {
            // Not fatal: the per-account lockout still applies. But an operator
            // must know that brute-force limits are per process, not per cluster.
            logger.warn("REDIS_URL is not set: sign-in and OTP rate limits are per process only.");
          }
          return new InMemoryRateLimiter(WINDOW_CLOCK);
        }

        const client = new Redis(env.REDIS_URL, {
          // Fail fast instead of queueing a sign-in behind a dead connection.
          enableOfflineQueue: false,
          maxRetriesPerRequest: 1,
          connectTimeout: 2_000,
          retryStrategy: (attempt) => Math.min(attempt * 200, 2_000),
        });
        client.on("error", (error: Error) => {
          if (client.status === "ready") return;
          logger.warn(`Redis connection error: ${error.message}`);
        });

        return new RedisRateLimiter(client, WINDOW_CLOCK, {
          keyPrefix: `${env.REDIS_KEY_PREFIX}:rl:`,
        });
      },
    },
  ],
  exports: [RATE_LIMITER],
})
export class RateLimitModule implements OnApplicationShutdown {
  constructor(@Optional() @Inject(RATE_LIMITER) private readonly limiter?: RateLimiter) {}

  async onApplicationShutdown(): Promise<void> {
    if (this.limiter instanceof RedisRateLimiter) {
      await this.limiter.close();
    }
  }
}
