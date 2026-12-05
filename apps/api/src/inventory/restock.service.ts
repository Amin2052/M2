import { Injectable } from "@nestjs/common";
import type { RestockSubscriptionSummary } from "@bd/contracts";
import type { RestockListQuery, RestockSubscriptionInput } from "@bd/validation";

import { PrismaService } from "../prisma/prisma.service.js";
import { available } from "./inventory.domain.js";
import { inventoryConflict, inventoryNotFound } from "./inventory.errors.js";

/**
 * "Tell me when this is back" (P4-05).
 *
 * There are no customer accounts (workplan §1.1), so a subscription is one email
 * against one variant. Subscribing twice is the same row, and subscribing to
 * something already in stock is refused rather than promised: the shopper should
 * buy it now instead of waiting for a message.
 */
@Injectable()
export class RestockService {
  constructor(private readonly prisma: PrismaService) {}

  async subscribe(
    variantId: string,
    input: RestockSubscriptionInput,
  ): Promise<{ id: string; status: RestockSubscriptionSummary["status"] }> {
    const variant = await this.prisma.productVariant.findFirst({
      where: {
        id: variantId,
        product: { status: "PUBLISHED", deletedAt: null },
      },
      select: {
        id: true,
        status: true,
        stockLevel: { select: { onHand: true, reserved: true } },
      },
    });
    if (!variant || variant.status !== "ACTIVE") throw inventoryNotFound("Variant");

    if (variant.stockLevel && available(variant.stockLevel) > 0) {
      throw inventoryConflict(
        "ALREADY_IN_STOCK",
        "This option is in stock right now, so there is nothing to wait for.",
      );
    }

    const saved = await this.prisma.restockSubscription.upsert({
      where: { variantId_email: { variantId, email: input.email } },
      create: { variantId, email: input.email, locale: input.locale },
      update: { status: "ACTIVE", notifiedAt: null, locale: input.locale },
    });

    return { id: saved.id, status: saved.status };
  }

  async list(query: RestockListQuery): Promise<{ items: RestockSubscriptionSummary[] }> {
    const rows = await this.prisma.restockSubscription.findMany({
      where: query.variantId ? { variantId: query.variantId } : {},
      include: { variant: { select: { sku: true } } },
      orderBy: { createdAt: "desc" },
      take: query.limit,
    });

    return {
      items: rows.map((row) => ({
        id: row.id,
        variantId: row.variantId,
        sku: row.variant.sku,
        email: row.email,
        locale: row.locale as "en" | "bn",
        status: row.status as RestockSubscriptionSummary["status"],
        createdAt: row.createdAt.toISOString(),
        notifiedAt: row.notifiedAt?.toISOString() ?? null,
      })),
    };
  }
}
