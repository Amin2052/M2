import { Module } from "@nestjs/common";

import { PrismaModule } from "../prisma/prisma.module.js";
import { InventoryAdminController } from "./inventory-admin.controller.js";
import { InventoryAlertsService } from "./inventory-alerts.service.js";
import { InventoryService } from "./inventory.service.js";
import { RestockAdminController, RestockController } from "./restock.controller.js";
import { RestockService } from "./restock.service.js";

@Module({
  imports: [PrismaModule],
  controllers: [InventoryAdminController, RestockController, RestockAdminController],
  providers: [InventoryService, RestockService, InventoryAlertsService],
  // Checkout (Phase 5) and shipping (Phase 7) reserve, release and consume
  // through this service so the atomic rule has one implementation.
  exports: [InventoryService],
})
export class InventoryModule {}
