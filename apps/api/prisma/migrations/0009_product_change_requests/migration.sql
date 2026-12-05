-- Significant-edit approvals (Phase 3 gate carry-over P3-15).
--
-- A published product's live rows are only changed by a publisher. An editor's
-- save is stored here as a validated payload and the storefront keeps serving the
-- approved version. Table and index statements follow
-- `prisma migrate diff --from-empty --to-schema`; the handwritten tail adds the
-- one-PENDING-request-per-product rule and a non-empty summary.

CREATE TYPE "ProductChangeRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "product_change_requests" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "status" "ProductChangeRequestStatus" NOT NULL DEFAULT 'PENDING',
    "summary" TEXT NOT NULL,
    "changed_fields" TEXT[] NOT NULL,
    "payload" JSONB NOT NULL,
    "note" TEXT,
    "requested_by_id" UUID NOT NULL,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "review_note" TEXT,

    CONSTRAINT "product_change_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "product_change_requests_product_id_status_idx" ON "product_change_requests"("product_id", "status");
CREATE INDEX "product_change_requests_status_requested_at_idx" ON "product_change_requests"("status", "requested_at");

ALTER TABLE "product_change_requests" ADD CONSTRAINT "product_change_requests_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Handwritten invariants.

-- One queue entry per product: a second editor hitting save must not overwrite
-- the first request, and the reviewer must not be asked to compare two payloads.
CREATE UNIQUE INDEX "product_change_requests_one_pending_key"
    ON "product_change_requests"("product_id")
    WHERE "status" = 'PENDING';

ALTER TABLE "product_change_requests"
    ADD CONSTRAINT "product_change_requests_summary_check"
    CHECK (char_length("summary") > 0 AND array_length("changed_fields", 1) >= 1);
