import { describe, expect, it } from "vitest";

import { loadEnv, parseRedisUrl } from "./config.js";

describe("parseRedisUrl", () => {
  it("reads host, port and database", () => {
    expect(parseRedisUrl("redis://localhost:6380/2")).toEqual({
      host: "localhost",
      port: 6380,
      db: 2,
    });
  });

  it("decodes a password and defaults the port", () => {
    expect(parseRedisUrl("redis://:p%40ss@cache.internal")).toEqual({
      host: "cache.internal",
      port: 6379,
      password: "p@ss",
      db: 0,
    });
  });

  it("rejects a non-redis scheme", () => {
    expect(() => parseRedisUrl("http://localhost:6379")).toThrow(/redis:/);
  });
});

describe("loadEnv", () => {
  it("requires DATABASE_URL", () => {
    expect(() => loadEnv({} as NodeJS.ProcessEnv)).toThrow(/DATABASE_URL/);
  });

  it("applies documented defaults", () => {
    const env = loadEnv({
      DATABASE_URL: "postgresql://u:p@localhost:5432/db",
    } as NodeJS.ProcessEnv);
    expect(env.OUTBOX_BATCH_SIZE).toBe(20);
    expect(env.OUTBOX_MAX_ATTEMPTS).toBe(8);
    expect(env.NODE_ENV).toBe("development");
    expect(env.REDIS_URL).toBeUndefined();
  });
});
