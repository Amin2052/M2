import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type {
  StockBulkResult,
  StockLevelSummary,
  StockMovementSummary,
  StaffActor,
} from "@bd/contracts";
import {
  reservationReleaseSchema,
  stockAdjustSchema,
  stockBulkSchema,
  stockListQuerySchema,
  stockMovementQuerySchema,
} from "@bd/validation";
import { z } from "zod";

import { parseInput } from "../common/validation.js";
import { CurrentStaff, RequirePermissions } from "../identity/rbac/auth.decorators.js";
import { InventoryService } from "./inventory.service.js";

const thresholdSchema = z.object({
  lowStockThreshold: z.coerce.number().int().min(0).max(100_000),
});

/**
 * Staff inventory management. Reading stock is `inventory.view`; every write is
 * `inventory.edit`, and each one lands in the audit log with before/after values.
 */
@Controller("admin/inventory")
export class InventoryAdminController {
  constructor(private readonly inventory: InventoryService) {}

  @Get("stock")
  @RequirePermissions("inventory.view")
  async listStock(@Query() query: unknown): Promise<{
    items: StockLevelSummary[];
    nextCursor: string | null;
  }> {
    return this.inventory.listLevels(parseInput(stockListQuerySchema, query));
  }

  @Get("stock/:variantId")
  @RequirePermissions("inventory.view")
  async getStock(@Param("variantId") variantId: string): Promise<StockLevelSummary> {
    return this.inventory.getLevel(variantId);
  }

  @Get("movements")
  @RequirePermissions("inventory.view")
  async movements(@Query() query: unknown): Promise<{
    items: StockMovementSummary[];
    nextCursor: string | null;
  }> {
    return this.inventory.listMovements(parseInput(stockMovementQuerySchema, query));
  }

  @Post("stock/:variantId/adjust")
  @RequirePermissions("inventory.edit")
  async adjust(
    @CurrentStaff() staff: StaffActor,
    @Param("variantId") variantId: string,
    @Body() body: unknown,
  ): Promise<{ variantId: string; onHand: number; reserved: number }> {
    return this.inventory.adjust(staff, variantId, parseInput(stockAdjustSchema, body));
  }

  @Post("stock/bulk")
  @RequirePermissions("inventory.edit")
  async bulk(@CurrentStaff() staff: StaffActor, @Body() body: unknown): Promise<StockBulkResult> {
    const { csv } = parseInput(stockBulkSchema, body);
    return this.inventory.bulkSet(staff, csv);
  }

  @Patch("stock/:variantId/threshold")
  @RequirePermissions("inventory.edit")
  async threshold(
    @CurrentStaff() staff: StaffActor,
    @Param("variantId") variantId: string,
    @Body() body: unknown,
  ): Promise<{ variantId: string; lowStockThreshold: number }> {
    const { lowStockThreshold } = parseInput(thresholdSchema, body);
    return this.inventory.setLowStockThreshold(staff, variantId, lowStockThreshold);
  }

  @Post("reservations/:id/release")
  @RequirePermissions("inventory.edit")
  async release(
    @CurrentStaff() staff: StaffActor,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<{ id: string; status: string }> {
    const { note } = parseInput(reservationReleaseSchema, body);
    return this.inventory.resolveReservation(staff, id, "RELEASED", note);
  }
}
