import { Injectable, Logger } from "@nestjs/common";

import { AUDIT_ACTIONS } from "../audit/audit.types.js";
import { AuditService } from "../audit/audit.service.js";
import { NotificationService } from "../notifications/notification.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { crossedLowStock, restockResolved } from "./inventory.alerts.js";
import { available, type StockSnapshot } from "./inventory.domain.js";

/**
 * Side effects of a stock change: staff-facing low-stock alerts and waiting-list
 * messages.
 *
 * Both run after the transaction that changed the balance has committed, so a
 * notification failure can never roll back a stock adjustment. Delivery itself is
 * the outbox's job — this only writes the row.
 */
@Injectable()
export class InventoryAlertsService {
  private readonly logger = new Logger("InventoryAlertsService");

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly audit: AuditService,
  ) {}

  async afterChange(
    variantId: string,
    before: StockSnapshot,
    after: StockSnapshot,
    threshold: number,
  ): Promise<void> {
    const transition = { before, after, threshold };

    if (crossedLowStock(transition)) {
      this.logger.warn(
        `Variant ${variantId} is low on stock: ${available(after)} sellable, threshold ${threshold}`,
      );
      await this.audit.record({
        actorType: "SYSTEM",
        actorId: null,
        actorLabel: "inventory",
        action: AUDIT_ACTIONS.inventoryLowStock,
        entityType: "stock_level",
        entityId: variantId,
        summary: `Stock fell to ${available(after)} sellable (threshold ${threshold})`,
        metadata: {
          variantId,
          availableBefore: available(before),
          availableAfter: available(after),
          threshold,
        },
      });
    }

    if (restockResolved(transition)) {
      await this.notifySubscribers(variantId);
    }
  }

  /**
   * Emails everyone waiting on this variant, then marks their subscriptions
   * `NOTIFIED` in the same pass. A failed queue write leaves the rows ACTIVE, so
   * the next restock tries again rather than losing them silently.
   */
  async notifySubscribers(variantId: string): Promise<number> {
    const subscriptions = await this.prisma.restockSubscription.findMany({
      where: { variantId, status: "ACTIVE" },
      take: 200,
      include: {
        variant: {
          select: {
            sku: true,
            product: {
              select: {
                translations: { where: { locale: "en" }, select: { name: true } },
              },
            },
          },
        },
      },
    });
    if (subscriptions.length === 0) return 0;

    const sku = subscriptions[0]?.variant.sku ?? "";
    const productName = subscriptions[0]?.variant.product.translations[0]?.name ?? "";

    for (const subscription of subscriptions) {
      await this.notifications.queue({
        channel: "EMAIL",
        recipient: subscription.email,
        template: "restock_available",
        locale: subscription.locale as "en" | "bn",
        data: { sku, productName, variantId },
      });
    }

    await this.prisma.restockSubscription.updateMany({
      where: { id: { in: subscriptions.map((subscription) => subscription.id) } },
      data: { status: "NOTIFIED", notifiedAt: new Date() },
    });

    await this.audit.record({
      actorType: "SYSTEM",
      actorId: null,
      actorLabel: "inventory",
      action: AUDIT_ACTIONS.restockNotified,
      entityType: "stock_level",
      entityId: variantId,
      summary: `Told ${subscriptions.length} subscriber(s) that ${sku} is back`,
      metadata: { variantId, count: subscriptions.length },
    });

    return subscriptions.length;
  }
}
