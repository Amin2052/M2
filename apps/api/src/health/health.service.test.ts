import { describe, expect, it } from "vitest";

import { loadEnv } from "../config/env.js";
import { HealthService } from "./health.service.js";

describe("HealthService", () => {
  it("reports an ok health payload from validated configuration", () => {
    const service = new HealthService(
      loadEnv({ NODE_ENV: "test", API_PORT: "4000", APP_VERSION: "9.9.9" }),
    );

    const health = service.getHealth();

    expect(health.status).toBe("ok");
    expect(health.service).toBe("api");
    expect(health.version).toBe("9.9.9");
    expect(health.environment).toBe("test");
    expect(health.checks).toEqual([{ name: "process", status: "ok" }]);
    expect(Number.isNaN(Date.parse(health.timestamp))).toBe(false);
  });
});
