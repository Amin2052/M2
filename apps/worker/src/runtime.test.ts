import { describe, expect, it } from "vitest";

import { WorkerRuntime } from "./runtime.js";

describe("WorkerRuntime", () => {
  it("starts once and stops gracefully", async () => {
    const runtime = new WorkerRuntime({ name: "test-worker" });

    expect(runtime.isRunning).toBe(false);
    runtime.start();
    runtime.start();
    expect(runtime.isRunning).toBe(true);

    await runtime.stop("SIGTERM");
    expect(runtime.isRunning).toBe(false);
  });
});
