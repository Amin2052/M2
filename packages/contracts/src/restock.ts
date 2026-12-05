/**
 * Restock subscriptions (workplan §4, `TASKS.md` P4-05).
 *
 * The storefront has no customer accounts (workplan §1.1), so a "tell me when
 * this is back" request is one email address against one variant. Nothing here
 * identifies a shopper beyond that address.
 */

export const RESTOCK_SUBSCRIPTION_STATUSES = ["ACTIVE", "NOTIFIED", "CANCELLED"] as const;
export type RestockSubscriptionStatus = (typeof RESTOCK_SUBSCRIPTION_STATUSES)[number];

export interface RestockSubscriptionSummary {
  id: string;
  variantId: string;
  sku: string;
  email: string;
  locale: "en" | "bn";
  status: RestockSubscriptionStatus;
  createdAt: string;
  notifiedAt: string | null;
}

/** The public response deliberately says nothing about other subscribers. */
export interface RestockSubscriptionAccepted {
  id: string;
  status: RestockSubscriptionStatus;
}
