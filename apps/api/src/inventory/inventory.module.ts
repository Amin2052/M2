import { Module } from "@nestjs/common";

import { PrismaModule } from "../prisma/prisma.module.js";
import { InventoryAdminController } from "./inventory-admin.controller.js";
import { InventoryService } from "./inventory.service.js";

@Module({
  imports: [PrismaModule],
  controllers: [InventoryAdminController],
  providers: [InventoryService],
  // Checkout (Phase 5) and shipping (Phase 7) reserve, release and consume
  // through this service so the atomic rule has one implementation.
  exports: [InventoryService],
})
export class InventoryModule {}
