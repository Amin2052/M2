-- Inventory (Phase 4): one stock pool per variant, an append-only movement
-- ledger and reservations that are claimed at order creation and released or
-- consumed later (WORKPLAN.md §3).
--
-- Table, index and foreign-key statements come from
-- `prisma migrate diff --from-empty --to-schema`, restricted to what this phase
-- adds. The handwritten tail holds invariants the Prisma schema cannot express:
-- the non-negative and reserved-below-on-hand CHECKs, at most one ACTIVE
-- reservation per order item, and the trigger that makes movements append-only.


CREATE TYPE "StockMovementType" AS ENUM ('ADMIN_ADJUSTMENT', 'SALE', 'RETURN_RESTOCK', 'CANCEL_RESTOCK', 'INITIAL_IMPORT');
CREATE TYPE "StockReservationStatus" AS ENUM ('ACTIVE', 'RELEASED', 'CONSUMED', 'EXPIRED');

CREATE TABLE "stock_levels" (
    "id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "on_hand" INTEGER NOT NULL DEFAULT 0,
    "reserved" INTEGER NOT NULL DEFAULT 0,
    "low_stock_threshold" INTEGER NOT NULL DEFAULT 5,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_levels_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "type" "StockMovementType" NOT NULL,
    "quantity_delta" INTEGER NOT NULL,
    "on_hand_before" INTEGER NOT NULL,
    "on_hand_after" INTEGER NOT NULL,
    "reserved_before" INTEGER NOT NULL,
    "reserved_after" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "reference" TEXT,
    "actor_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "stock_reservations" (
    "id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "order_item_id" UUID,
    "quantity" INTEGER NOT NULL,
    "status" "StockReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "reference" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_reservations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "stock_levels_variant_id_key" ON "stock_levels"("variant_id");
CREATE INDEX "stock_movements_variant_id_created_at_idx" ON "stock_movements"("variant_id", "created_at");
CREATE INDEX "stock_movements_type_created_at_idx" ON "stock_movements"("type", "created_at");
CREATE INDEX "stock_reservations_variant_id_status_idx" ON "stock_reservations"("variant_id", "status");
CREATE INDEX "stock_reservations_status_expires_at_idx" ON "stock_reservations"("status", "expires_at");

ALTER TABLE "stock_levels" ADD CONSTRAINT "stock_levels_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Handwritten invariants.

-- The row itself encodes "overselling is impossible": nobody can reserve more
-- than is on hand, and no adjustment may leave the pool inconsistent.
ALTER TABLE "stock_levels"
    ADD CONSTRAINT "stock_levels_balances_check"
    CHECK ("on_hand" >= 0 AND "reserved" >= 0 AND "reserved" <= "on_hand" AND "low_stock_threshold" >= 0);

ALTER TABLE "stock_movements"
    ADD CONSTRAINT "stock_movements_quantity_check"
    CHECK ("quantity_delta" <> 0 AND "on_hand_after" >= 0 AND "reserved_after" >= 0
           AND "on_hand_after" - "on_hand_before" = "quantity_delta");

ALTER TABLE "stock_reservations"
    ADD CONSTRAINT "stock_reservations_quantity_check"
    CHECK ("quantity" > 0);

-- Two concurrent requests for the same order item must not both hold stock.
CREATE UNIQUE INDEX "stock_reservations_active_order_item_key"
    ON "stock_reservations"("order_item_id")
    WHERE "status" = 'ACTIVE' AND "order_item_id" IS NOT NULL;

-- The movement ledger is the record of what happened; correcting it would make
-- the nightly reconciliation meaningless. Same pattern as `audit_events`.
CREATE OR REPLACE FUNCTION "stock_movements_append_only"()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'stock_movements is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "stock_movements_no_update"
    BEFORE UPDATE OR DELETE ON "stock_movements"
    FOR EACH ROW EXECUTE FUNCTION "stock_movements_append_only"();
