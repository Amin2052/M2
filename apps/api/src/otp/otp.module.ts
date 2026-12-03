import { Module } from "@nestjs/common";

import { IdentityModule } from "../identity/identity.module.js";
import { PrismaModule } from "../prisma/prisma.module.js";
import { OtpService } from "./otp.service.js";

/**
 * No HTTP routes yet: checkout, wishlist and returns call the service in the
 * phase that exposes them, which keeps unauthenticated OTP endpoints out of the
 * Phase 2 surface (workplan section 1.1).
 */
@Module({
  imports: [PrismaModule, IdentityModule],
  providers: [OtpService],
  exports: [OtpService],
})
export class OtpModule {}
