/**
 * Alerts derived from a stock balance change (`TASKS.md` P4-05).
 *
 * Two independent questions, both answered from the before/after snapshots so no
 * extra query is needed and the answer cannot depend on read timing:
 * — did the variant just become low or out of stock, and
 * — did it just become sellable again, meaning restock subscribers should be told.
 */

import { available, stockStatus, type StockSnapshot } from "./inventory.domain.js";

export interface BalanceTransition {
  before: StockSnapshot;
  after: StockSnapshot;
  /** The variant's own low-stock threshold, not a global constant. */
  threshold: number;
}

/** True only when the change is what pushed stock below the threshold. */
export function crossedLowStock(transition: BalanceTransition): boolean {
  const before = stockStatus(transition.before, transition.threshold);
  const after = stockStatus(transition.after, transition.threshold);
  return before === "IN_STOCK" && after !== "IN_STOCK";
}

/** True when stock was unsellable and now is not: the moment to notify waiters. */
export function restockResolved(transition: BalanceTransition): boolean {
  return available(transition.before) <= 0 && available(transition.after) > 0;
}
