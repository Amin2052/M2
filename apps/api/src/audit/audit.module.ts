import { Global, Module } from "@nestjs/common";

import { PrismaModule } from "../prisma/prisma.module.js";
import { AuditController } from "./audit.controller.js";
import { AuditService } from "./audit.service.js";

/**
 * Global so every module can emit an audit record without importing a feature
 * module (which would invite cycles).
 */
@Global()
@Module({
  imports: [PrismaModule],
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
