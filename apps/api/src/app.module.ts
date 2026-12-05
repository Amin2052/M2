import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";

import { AuditModule } from "./audit/audit.module.js";
import { CatalogModule } from "./catalog/catalog.module.js";
import { AllExceptionsFilter } from "./common/all-exceptions.filter.js";
import { RateLimitModule } from "./common/rate-limit/rate-limit.module.js";
import { EnvModule } from "./config/env.provider.js";
import { HealthModule } from "./health/health.module.js";
import { InventoryModule } from "./inventory/inventory.module.js";
import { NotificationsModule } from "./notifications/notifications.module.js";
import { OtpModule } from "./otp/otp.module.js";
import { SettingsModule } from "./settings/settings.module.js";
import { IdentityModule } from "./identity/identity.module.js";
import { AuthGuard } from "./identity/rbac/auth.guard.js";
import { PermissionsGuard } from "./identity/rbac/permissions.guard.js";
import { PrismaModule } from "./prisma/prisma.module.js";

@Module({
  imports: [
    EnvModule,
    PrismaModule,
    RateLimitModule,
    AuditModule,
    CatalogModule,
    InventoryModule,
    NotificationsModule,
    IdentityModule,
    OtpModule,
    SettingsModule,
    HealthModule,
  ],
  providers: [
    // Deny by default: every route needs a session and its declared permissions
    // unless it is explicitly marked `@Public()`.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    // Every error leaves as the documented `ApiErrorBody` envelope.
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
