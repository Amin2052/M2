import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";

import { EnvModule } from "./config/env.provider.js";
import { HealthModule } from "./health/health.module.js";
import { IdentityModule } from "./identity/identity.module.js";
import { AuthGuard } from "./identity/rbac/auth.guard.js";
import { PermissionsGuard } from "./identity/rbac/permissions.guard.js";
import { PrismaModule } from "./prisma/prisma.module.js";

@Module({
  imports: [EnvModule, PrismaModule, IdentityModule, HealthModule],
  providers: [
    // Deny by default: every route needs a session and its declared permissions
    // unless it is explicitly marked `@Public()`.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
