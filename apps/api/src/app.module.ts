import { Module } from "@nestjs/common";

import { EnvModule } from "./config/env.provider.js";
import { HealthModule } from "./health/health.module.js";

@Module({
  imports: [EnvModule, HealthModule],
})
export class AppModule {}
