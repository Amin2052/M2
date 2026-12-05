/**
 * Significant-edit approvals (workplan §2, `TASKS.md` P3-15).
 *
 * A published product's live rows only change when a publisher approves: an
 * editor's save becomes a `ProductChangeRequest`, and the storefront keeps
 * serving the approved version until then.
 */

import type { CatalogStatus } from "./catalog.js";

export const PRODUCT_CHANGE_REQUEST_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type ProductChangeRequestStatus = (typeof PRODUCT_CHANGE_REQUEST_STATUSES)[number];

export interface ProductChangeRequestSummary {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  status: ProductChangeRequestStatus;
  /** Human-readable list of what the change touches, e.g. "variants and prices". */
  summary: string;
  changedFields: string[];
  note: string | null;
  requestedById: string | null;
  requestedByCode: string | null;
  requestedAt: string;
  reviewedById: string | null;
  reviewedByCode: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
}

/**
 * Result of `PATCH /admin/catalog/products/:id`. `applied: false` means the edit
 * was queued for approval and the live product did not change.
 */
export interface ProductUpdateResult {
  id: string;
  status: CatalogStatus;
  applied: boolean;
  changeRequestId: string | null;
}
