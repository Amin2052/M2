import { describe, expect, it } from "vitest";

import { FakeClock } from "../../identity/testing/in-memory.testing.js";
import { InMemoryRateLimiter } from "./in-memory-rate-limiter.js";
import { RedisRateLimiter, type RedisEvalClient } from "./redis-rate-limiter.js";

const WINDOW = 60_000;

describe("InMemoryRateLimiter", () => {
  it("allows attempts up to the limit, then blocks without recording", async () => {
    const clock = new FakeClock();
    const limiter = new InMemoryRateLimiter(clock);
    const keys = ["login:id:a@example.com", "login:ip:203.0.113.10"];

    await expect(limiter.consume({ keys, limit: 2, windowMs: WINDOW })).resolves.toBe(true);
    await expect(limiter.consume({ keys, limit: 2, windowMs: WINDOW })).resolves.toBe(true);
    await expect(limiter.consume({ keys, limit: 2, windowMs: WINDOW })).resolves.toBe(false);
    await expect(limiter.consume({ keys, limit: 2, windowMs: WINDOW })).resolves.toBe(false);

    clock.advanceMs(WINDOW + 1);
    await expect(limiter.consume({ keys, limit: 2, windowMs: WINDOW })).resolves.toBe(true);
  });

  it("blocks when any one key is exhausted", async () => {
    const clock = new FakeClock();
    const limiter = new InMemoryRateLimiter(clock);

    await limiter.consume({ keys: ["ip:203.0.113.10"], limit: 1, windowMs: WINDOW });

    await expect(
      limiter.consume({
        keys: ["id:fresh@example.com", "ip:203.0.113.10"],
        limit: 1,
        windowMs: WINDOW,
      }),
    ).resolves.toBe(false);

    // The blocked attempt recorded nothing for the key that was still free.
    await expect(
      limiter.consume({ keys: ["id:fresh@example.com"], limit: 1, windowMs: WINDOW }),
    ).resolves.toBe(true);
  });
});

interface EvalCall {
  script: string;
  numKeys: number;
  args: (string | number)[];
}

class FakeRedis implements RedisEvalClient {
  readonly calls: EvalCall[] = [];
  blocked = 0;
  failure: Error | null = null;
  quitCalled = false;

  async eval(script: string, numKeys: number, ...args: (string | number)[]): Promise<unknown> {
    this.calls.push({ script, numKeys, args });
    if (this.failure) throw this.failure;
    return this.blocked;
  }

  async quit(): Promise<unknown> {
    this.quitCalled = true;
    return "OK";
  }
}

describe("RedisRateLimiter", () => {
  it("evaluates the sliding window with prefixed keys, limit and window", async () => {
    const client = new FakeRedis();
    const limiter = new RedisRateLimiter(client, new FakeClock(), { keyPrefix: "test:rl:" });

    await expect(
      limiter.consume({
        keys: ["login:id:a@example.com", "login:ip:203.0.113.10"],
        limit: 10,
        windowMs: WINDOW,
      }),
    ).resolves.toBe(true);

    const [call] = client.calls;
    expect(call?.numKeys).toBe(2);
    expect(call?.args.slice(0, 2)).toEqual([
      "test:rl:login:id:a@example.com",
      "test:rl:login:ip:203.0.113.10",
    ]);
    expect(call?.args.slice(2, 4)).toEqual([10, WINDOW]);
    expect(call?.script).toContain("ZREMRANGEBYSCORE");
    expect(call?.script).toContain("PEXPIRE");
  });

  it("maps a blocked reply to a refusal", async () => {
    const client = new FakeRedis();
    client.blocked = 1;
    const limiter = new RedisRateLimiter(client, new FakeClock());

    await expect(
      limiter.consume({ keys: ["login:id:a"], limit: 1, windowMs: WINDOW }),
    ).resolves.toBe(false);
  });

  it("gives each attempt a distinct member so same-millisecond attempts are counted", async () => {
    const client = new FakeRedis();
    const limiter = new RedisRateLimiter(client, new FakeClock());

    await limiter.consume({ keys: ["login:id:a"], limit: 5, windowMs: WINDOW });
    await limiter.consume({ keys: ["login:id:a"], limit: 5, windowMs: WINDOW });

    const members = client.calls.map((call) => String(call.args.at(-1)));
    expect(members[0]).not.toBe(members[1]);
  });

  it("falls back to the local window when Redis fails, instead of blocking sign-in", async () => {
    const client = new FakeRedis();
    client.failure = new Error("connection is closed");
    const limiter = new RedisRateLimiter(client, new FakeClock());

    await expect(
      limiter.consume({ keys: ["login:id:a"], limit: 1, windowMs: WINDOW }),
    ).resolves.toBe(true);

    // The fallback still counts, so a dead Redis is not an unlimited bypass.
    client.failure = new Error("connection is closed");
    await expect(
      limiter.consume({ keys: ["login:id:a"], limit: 1, windowMs: WINDOW }),
    ).resolves.toBe(false);
  });

  it("closes the client on shutdown", async () => {
    const client = new FakeRedis();
    const limiter = new RedisRateLimiter(client, new FakeClock());

    await limiter.close();

    expect(client.quitCalled).toBe(true);
  });
});
