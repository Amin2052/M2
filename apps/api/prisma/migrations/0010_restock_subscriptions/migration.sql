-- Restock subscriptions (Phase 4, P4-05).
--
-- The storefront has no customer accounts, so "tell me when this is back" is one
-- email address against one variant. The unique key makes asking twice idempotent
-- instead of sending two messages later.

CREATE TYPE "RestockSubscriptionStatus" AS ENUM ('ACTIVE', 'NOTIFIED', 'CANCELLED');

CREATE TABLE "restock_subscriptions" (
    "id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "email" CITEXT NOT NULL,
    "locale" "Locale" NOT NULL DEFAULT 'en',
    "status" "RestockSubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "notified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "restock_subscriptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "restock_subscriptions_variant_id_email_key" ON "restock_subscriptions"("variant_id", "email");
CREATE INDEX "restock_subscriptions_variant_id_status_idx" ON "restock_subscriptions"("variant_id", "status");

ALTER TABLE "restock_subscriptions" ADD CONSTRAINT "restock_subscriptions_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A row that cannot receive mail is not a subscription; the API validates the
-- shape first and this CHECK is the last line.
ALTER TABLE "restock_subscriptions"
    ADD CONSTRAINT "restock_subscriptions_email_check"
    CHECK (char_length("email") BETWEEN 3 AND 254 AND position('@' in "email") > 1);
