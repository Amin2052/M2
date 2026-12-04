-- Catalog (Phase 3): categories, brands, products and their per-locale text,
-- options and variants, media links and publish snapshots.
--
-- Generated from `prisma migrate diff --from-empty --to-schema`, restricted to
-- the statements the catalog adds. The handwritten tail below is not expressible
-- in the Prisma schema: CHECK constraints and the partial unique index that keeps
-- exactly one primary category per product.

CREATE TYPE "Locale" AS ENUM ('en', 'bn');
CREATE TYPE "CatalogStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "VariantStatus" AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TABLE "categories" ( "id" UUID NOT NULL, "parent_id" UUID, "sort_order" INTEGER NOT NULL DEFAULT 0, "status" "CatalogStatus" NOT NULL DEFAULT 'DRAFT', "published_at" TIMESTAMP(3), "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL, "deleted_at" TIMESTAMP(3), CONSTRAINT "categories_pkey" PRIMARY KEY ("id") );
CREATE TABLE "category_translations" ( "id" UUID NOT NULL, "category_id" UUID NOT NULL, "locale" "Locale" NOT NULL, "name" TEXT NOT NULL, "slug" TEXT NOT NULL, "description" TEXT NOT NULL DEFAULT '', "meta_title" TEXT, "meta_description" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL, CONSTRAINT "category_translations_pkey" PRIMARY KEY ("id") );
CREATE TABLE "brands" ( "id" UUID NOT NULL, "status" "CatalogStatus" NOT NULL DEFAULT 'DRAFT', "logo_key" TEXT, "website_url" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL, "deleted_at" TIMESTAMP(3), CONSTRAINT "brands_pkey" PRIMARY KEY ("id") );
CREATE TABLE "brand_translations" ( "id" UUID NOT NULL, "brand_id" UUID NOT NULL, "locale" "Locale" NOT NULL, "name" TEXT NOT NULL, "slug" TEXT NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL, CONSTRAINT "brand_translations_pkey" PRIMARY KEY ("id") );
CREATE TABLE "products" ( "id" UUID NOT NULL, "code" CITEXT NOT NULL, "brand_id" UUID, "status" "CatalogStatus" NOT NULL DEFAULT 'DRAFT', "published_at" TIMESTAMP(3), "created_by_id" UUID, "updated_by_id" UUID, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL, "deleted_at" TIMESTAMP(3), CONSTRAINT "products_pkey" PRIMARY KEY ("id") );
CREATE TABLE "product_translations" ( "id" UUID NOT NULL, "product_id" UUID NOT NULL, "locale" "Locale" NOT NULL, "name" TEXT NOT NULL, "slug" TEXT NOT NULL, "short_description" TEXT NOT NULL DEFAULT '', "description" TEXT NOT NULL DEFAULT '', "meta_title" TEXT, "meta_description" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL, CONSTRAINT "product_translations_pkey" PRIMARY KEY ("id") );
CREATE TABLE "product_categories" ( "product_id" UUID NOT NULL, "category_id" UUID NOT NULL, "is_primary" BOOLEAN NOT NULL DEFAULT false, CONSTRAINT "product_categories_pkey" PRIMARY KEY ("product_id","category_id") );
CREATE TABLE "product_options" ( "id" UUID NOT NULL, "product_id" UUID NOT NULL, "code" TEXT NOT NULL, "sort_order" INTEGER NOT NULL DEFAULT 0, CONSTRAINT "product_options_pkey" PRIMARY KEY ("id") );
CREATE TABLE "product_option_translations" ( "id" UUID NOT NULL, "option_id" UUID NOT NULL, "locale" "Locale" NOT NULL, "name" TEXT NOT NULL, CONSTRAINT "product_option_translations_pkey" PRIMARY KEY ("id") );
CREATE TABLE "product_option_values" ( "id" UUID NOT NULL, "option_id" UUID NOT NULL, "code" TEXT NOT NULL, "sort_order" INTEGER NOT NULL DEFAULT 0, CONSTRAINT "product_option_values_pkey" PRIMARY KEY ("id") );
CREATE TABLE "product_option_value_translations" ( "id" UUID NOT NULL, "option_value_id" UUID NOT NULL, "locale" "Locale" NOT NULL, "name" TEXT NOT NULL, CONSTRAINT "product_option_value_translations_pkey" PRIMARY KEY ("id") );
CREATE TABLE "product_variants" ( "id" UUID NOT NULL, "product_id" UUID NOT NULL, "sku" CITEXT NOT NULL, "price_poisha" INTEGER NOT NULL, "compare_at_price_poisha" INTEGER, "weight_grams" INTEGER, "status" "VariantStatus" NOT NULL DEFAULT 'ACTIVE', "position" INTEGER NOT NULL DEFAULT 0, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL, CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id") );
CREATE TABLE "variant_option_values" ( "variant_id" UUID NOT NULL, "option_value_id" UUID NOT NULL, CONSTRAINT "variant_option_values_pkey" PRIMARY KEY ("variant_id","option_value_id") );
CREATE TABLE "product_media" ( "id" UUID NOT NULL, "product_id" UUID NOT NULL, "storage_key" TEXT NOT NULL, "mime_type" TEXT NOT NULL, "width" INTEGER NOT NULL, "height" INTEGER NOT NULL, "alt_en" TEXT, "alt_bn" TEXT, "position" INTEGER NOT NULL DEFAULT 0, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "product_media_pkey" PRIMARY KEY ("id") );
CREATE TABLE "product_media_variant_links" ( "media_id" UUID NOT NULL, "variant_id" UUID NOT NULL, CONSTRAINT "product_media_variant_links_pkey" PRIMARY KEY ("media_id","variant_id") );
CREATE TABLE "product_revisions" ( "id" UUID NOT NULL, "product_id" UUID NOT NULL, "revision_number" INTEGER NOT NULL, "snapshot" JSONB NOT NULL, "published_by_id" UUID, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "product_revisions_pkey" PRIMARY KEY ("id") );
CREATE INDEX "categories_parent_id_sort_order_idx" ON "categories"("parent_id", "sort_order");
CREATE INDEX "categories_status_sort_order_idx" ON "categories"("status", "sort_order");
CREATE INDEX "category_translations_name_idx" ON "category_translations"("name");
CREATE UNIQUE INDEX "category_translations_category_id_locale_key" ON "category_translations"("category_id", "locale");
CREATE UNIQUE INDEX "category_translations_locale_slug_key" ON "category_translations"("locale", "slug");
CREATE INDEX "brands_status_idx" ON "brands"("status");
CREATE UNIQUE INDEX "brand_translations_brand_id_locale_key" ON "brand_translations"("brand_id", "locale");
CREATE UNIQUE INDEX "brand_translations_locale_slug_key" ON "brand_translations"("locale", "slug");
CREATE UNIQUE INDEX "products_code_key" ON "products"("code");
CREATE INDEX "products_status_published_at_idx" ON "products"("status", "published_at");
CREATE INDEX "products_brand_id_idx" ON "products"("brand_id");
CREATE INDEX "products_code_idx" ON "products"("code");
CREATE INDEX "product_translations_name_idx" ON "product_translations"("name");
CREATE UNIQUE INDEX "product_translations_product_id_locale_key" ON "product_translations"("product_id", "locale");
CREATE UNIQUE INDEX "product_translations_locale_slug_key" ON "product_translations"("locale", "slug");
CREATE INDEX "product_categories_category_id_idx" ON "product_categories"("category_id");
CREATE UNIQUE INDEX "product_options_product_id_code_key" ON "product_options"("product_id", "code");
CREATE UNIQUE INDEX "product_option_translations_option_id_locale_key" ON "product_option_translations"("option_id", "locale");
CREATE UNIQUE INDEX "product_option_values_option_id_code_key" ON "product_option_values"("option_id", "code");
CREATE UNIQUE INDEX "product_option_value_translations_option_value_id_locale_key" ON "product_option_value_translations"("option_value_id", "locale");
CREATE UNIQUE INDEX "product_variants_sku_key" ON "product_variants"("sku");
CREATE INDEX "product_variants_product_id_position_idx" ON "product_variants"("product_id", "position");
CREATE INDEX "variant_option_values_option_value_id_idx" ON "variant_option_values"("option_value_id");
CREATE UNIQUE INDEX "product_media_storage_key_key" ON "product_media"("storage_key");
CREATE INDEX "product_media_product_id_position_idx" ON "product_media"("product_id", "position");
CREATE UNIQUE INDEX "product_revisions_product_id_revision_number_key" ON "product_revisions"("product_id", "revision_number");
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "category_translations" ADD CONSTRAINT "category_translations_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_translations" ADD CONSTRAINT "brand_translations_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "products_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "product_translations" ADD CONSTRAINT "product_translations_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_options" ADD CONSTRAINT "product_options_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_option_translations" ADD CONSTRAINT "product_option_translations_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "product_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_option_values" ADD CONSTRAINT "product_option_values_option_id_fkey" FOREIGN KEY ("option_id") REFERENCES "product_options"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_option_value_translations" ADD CONSTRAINT "product_option_value_translations_option_value_id_fkey" FOREIGN KEY ("option_value_id") REFERENCES "product_option_values"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "variant_option_values" ADD CONSTRAINT "variant_option_values_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "variant_option_values" ADD CONSTRAINT "variant_option_values_option_value_id_fkey" FOREIGN KEY ("option_value_id") REFERENCES "product_option_values"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_media" ADD CONSTRAINT "product_media_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_media_variant_links" ADD CONSTRAINT "product_media_variant_links_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "product_media"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_media_variant_links" ADD CONSTRAINT "product_media_variant_links_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_revisions" ADD CONSTRAINT "product_revisions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Handwritten invariants -----------------------------------------------------

-- A price is an integer number of poisha and never negative (ADR-017).
ALTER TABLE "product_variants"
    ADD CONSTRAINT "product_variants_price_non_negative" CHECK ("price_poisha" >= 0),
    ADD CONSTRAINT "product_variants_compare_at_non_negative" CHECK ("compare_at_price_poisha" IS NULL OR "compare_at_price_poisha" >= 0),
    ADD CONSTRAINT "product_variants_weight_positive" CHECK ("weight_grams" IS NULL OR "weight_grams" > 0);

-- A category cannot be its own parent.
ALTER TABLE "categories"
    ADD CONSTRAINT "categories_not_self_parent" CHECK ("parent_id" IS NULL OR "parent_id" <> "id");

-- At most one primary category per product, enforced by the database so a
-- concurrent link rewrite cannot leave two.
CREATE UNIQUE INDEX "product_categories_one_primary"
    ON "product_categories" ("product_id") WHERE "is_primary";

-- Trigram search over the two customer-facing names, one index per locale.
CREATE INDEX "product_translations_name_trgm"
    ON "product_translations" USING GIN ("name" gin_trgm_ops);
CREATE INDEX "category_translations_name_trgm"
    ON "category_translations" USING GIN ("name" gin_trgm_ops);
