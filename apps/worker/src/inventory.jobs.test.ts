import { afterEach, describe, expect, it, vi } from "vitest";

import { InventoryScheduler, type InventorySchedulerOptions } from "./inventory.jobs.js";

function scheduler(overrides: Partial<InventorySchedulerOptions> = {}) {
  const calls: string[] = [];
  const logs: { level: string; message: string }[] = [];
  const instance = new InventoryScheduler({
    releaseExpired: async () => {
      calls.push("expiry");
      return 2;
    },
    reconcile: async () => {
      calls.push("reconcile");
      return { checked: 3, problems: [] };
    },
    expiryIntervalMs: 1_000,
    reconcileIntervalMs: 5_000,
    log: (level, message) => logs.push({ level, message }),
    ...overrides,
  });
  return { instance, calls, logs };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("InventoryScheduler", () => {
  it("runs expiry and reconciliation on their own intervals", async () => {
    vi.useFakeTimers();
    const { instance, calls } = scheduler();
    instance.start();

    await vi.advanceTimersByTimeAsync(1_000);
    expect(calls).toEqual(["expiry"]);

    // Expiry every second, reconciliation every fifth: by t=4000 only expiry ran.
    await vi.advanceTimersByTimeAsync(3_000);
    expect(calls.filter((call) => call === "expiry")).toHaveLength(4);
    expect(calls).not.toContain("reconcile");

    await vi.advanceTimersByTimeAsync(1_000);
    expect(calls).toContain("reconcile");

    await instance.stop();
    const afterStop = calls.length;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(calls).toHaveLength(afterStop);
  });

  it("does not start a second pass while one is still running", async () => {
    const { instance, calls } = scheduler({
      releaseExpired: async () => {
        calls.push("expiry");
        await new Promise((resolve) => setTimeout(resolve, 20));
        return 1;
      },
    });

    const [first, second] = await Promise.all([instance.run("expiry"), instance.run("expiry")]);

    expect(calls).toEqual(["expiry"]);
    expect(first).toBe(1);
    expect(second).toBe(0);
  });

  it("logs a failed pass and stays available for the next one", async () => {
    let attempt = 0;
    const { instance, logs } = scheduler({
      reconcile: async () => {
        attempt += 1;
        if (attempt === 1) throw new Error("connection reset");
        return { checked: 1, problems: [] };
      },
    });

    expect(await instance.run("reconcile")).toBe(0);
    expect(logs[0]).toEqual({ level: "error", message: "reconcile job failed" });

    expect(await instance.run("reconcile")).toBe(1);
    expect(logs[1]?.level).toBe("info");
  });

  it("warns when reconciliation finds a mismatch", async () => {
    const { instance, logs } = scheduler({
      reconcile: async () => ({
        checked: 2,
        problems: ["v1: on_hand is 4 but movements add up to 5."],
      }),
    });

    await instance.run("reconcile");
    expect(logs[0]).toEqual({
      level: "warn",
      message: "stock reconciliation found 1 mismatch(es)",
    });
  });

  it("start is idempotent", async () => {
    vi.useFakeTimers();
    const { instance, calls } = scheduler();
    instance.start();
    instance.start();

    await vi.advanceTimersByTimeAsync(1_000);
    expect(calls).toEqual(["expiry"]);
    await instance.stop();
  });
});
