import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import type { RestockSubscriptionAccepted, RestockSubscriptionSummary } from "@bd/contracts";
import { restockListQuerySchema, restockSubscriptionSchema } from "@bd/validation";

import { z } from "zod";

import { parseInput } from "../common/validation.js";
import { Public } from "../identity/rbac/auth.decorators.js";
import { RequirePermissions } from "../identity/rbac/auth.decorators.js";
import { RestockService } from "./restock.service.js";

/**
 * The storefront's only inventory write. It is public because there are no
 * customer accounts, and it accepts nothing but an email address and a locale —
 * no quantity, no price and no identifier belonging to anyone else.
 */
@Controller("catalog/variants")
export class RestockController {
  constructor(private readonly restock: RestockService) {}

  @Post(":variantId/restock-subscriptions")
  @Public()
  async subscribe(
    @Param("variantId") variantId: string,
    @Body() body: unknown,
  ): Promise<RestockSubscriptionAccepted> {
    // A malformed id is a 400 from the validator, not a driver error from Prisma.
    const { variantId: id } = parseInput(
      z.object({ variantId: z.string().uuid("Invalid variant id") }),
      { variantId },
    );
    return this.restock.subscribe(id, parseInput(restockSubscriptionSchema, body));
  }
}

/** Staff view, so operations can see who is waiting for which variant. */
@Controller("admin/inventory/restock-subscriptions")
export class RestockAdminController {
  constructor(private readonly restock: RestockService) {}

  @Get()
  @RequirePermissions("inventory.view")
  async list(@Query() query: unknown): Promise<{ items: RestockSubscriptionSummary[] }> {
    return this.restock.list(parseInput(restockListQuerySchema, query));
  }
}
