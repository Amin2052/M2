import { Module } from "@nestjs/common";

import { PrismaModule } from "../prisma/prisma.module.js";
import { CatalogAdminController } from "./catalog-admin.controller.js";
import { CatalogAdminService } from "./catalog.admin.service.js";
import { CatalogController } from "./catalog.controller.js";
import { CatalogQueryService } from "./catalog.query.service.js";

@Module({
  imports: [PrismaModule],
  controllers: [CatalogController, CatalogAdminController],
  providers: [CatalogQueryService, CatalogAdminService],
  exports: [CatalogQueryService],
})
export class CatalogModule {}
