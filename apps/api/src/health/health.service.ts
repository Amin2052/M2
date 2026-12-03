import { Inject, Injectable } from "@nestjs/common";
import type { HealthCheck, HealthResponse } from "@bd/contracts";

import type { AppEnv } from "../config/env.js";
import { ENV } from "../config/env.provider.js";

@Injectable()
export class HealthService {
  constructor(@Inject(ENV) private readonly env: AppEnv) {}

  getHealth(): HealthResponse {
    // Only checks that are actually wired up are reported. Database and Redis
    // checks are added when those clients are introduced, never faked.
    const checks: HealthCheck[] = [{ name: "process", status: "ok" }];

    return {
      status: "ok",
      service: "api",
      version: this.env.APP_VERSION,
      environment: this.env.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      checks,
    };
  }
}
