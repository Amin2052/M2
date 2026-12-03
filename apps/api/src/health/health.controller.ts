import type { HealthResponse } from "@bd/contracts";
import { Controller, Get } from "@nestjs/common";

import { Public } from "../identity/rbac/auth.decorators.js";
import { HealthService } from "./health.service.js";

@Controller("health")
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Public()
  @Get()
  getHealth(): HealthResponse {
    return this.healthService.getHealth();
  }
}
