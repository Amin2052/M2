/** Shared transport contracts for inventory (workplan §3, §5). */

export type StockStatus = "OUT_OF_STOCK" | "LOW_STOCK" | "IN_STOCK";

export type StockMovementKind =
  "ADMIN_ADJUSTMENT" | "SALE" | "RETURN_RESTOCK" | "CANCEL_RESTOCK" | "INITIAL_IMPORT";

export interface StockLevelSummary {
  variantId: string;
  sku: string;
  productName: string;
  productId: string | null;
  onHand: number;
  reserved: number;
  available: number;
  lowStockThreshold: number;
  status: StockStatus;
  updatedAt: string;
}

export interface StockMovementSummary {
  id: string;
  variantId: string;
  sku: string | null;
  type: StockMovementKind;
  quantityDelta: number;
  onHandBefore: number;
  onHandAfter: number;
  reservedBefore: number;
  reservedAfter: number;
  reason: string;
  reference: string | null;
  createdAt: string;
}

export interface StockAdjustmentInput {
  delta: number;
  reason: string;
  reference?: string;
}

export interface StockBulkResult {
  updated: number;
  failures: { line: number; sku: string; message: string }[];
}

export interface StockReconciliationReport {
  checked: number;
  problems: string[];
}
