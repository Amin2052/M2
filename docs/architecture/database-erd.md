# Database ERD and schema rules

PostgreSQL 17. Money is `numeric(12,2)` in BDT for stored prices and integer minor units (poisha) on the wire — never floating point. All timestamps are `timestamptz`. Primary keys are UUIDv7 unless noted. Every table carries `created_at` and, where mutable, `updated_at`.

This document is the reviewed domain design. Tables are created by the migration of the phase that owns them; this is not a single initial migration.

## Conventions

- `*_translations` tables hold per-locale customer-facing text (`locale`, `name`, `slug`, `description`, `seo_*`), with English as the default and a defined Bangla fallback. Slugs are unique per locale.
- Append-only tables (`stock_movements`, `order_status_history`, `return_status_history`, `audit_events`, `refund_events`, `shipment_events`, `banner_daily_stats`) are protected by role grants: the application role has `INSERT`/`SELECT` only.
- Partial unique indexes enforce invariants that Prisma cannot express; they live in raw SQL migrations.
- Every table that stores personal data has an explicit retention note in `docs/architecture/threat-model.md`.

## Core relationships

```mermaid
erDiagram
  employees ||--o{ sessions : has
  employees ||--o{ login_attempts : attempts
  employees ||--o{ two_factor_methods : enrols
  roles ||--o{ role_permissions : grants
  permissions ||--o{ role_permissions : in
  roles ||--o{ employees : assigned
  employees ||--o{ audit_events : acts

  categories ||--o{ categories : parent
  categories ||--o{ product_categories : contains
  products ||--o{ product_categories : in
  brands ||--o{ products : owns
  products ||--o{ product_variants : has
  products ||--o{ product_options : defines
  product_options ||--o{ product_option_values : has
  product_variants ||--o{ variant_option_values : uses
  products ||--o{ product_media : has
  product_media ||--o{ product_media_variant_links : links
  product_variants ||--o{ product_media_variant_links : shown
  products ||--o| product_seo : has
  products ||--o{ product_revisions : pending
  product_variants ||--o{ restock_subscriptions : watched

  product_variants ||--o| stock_levels : holds
  product_variants ||--o{ stock_movements : records
  order_items ||--o| stock_reservations : reserves
  product_variants ||--o{ stock_reservations : reserved

  customer_contacts ||--o{ orders : places
  customer_contacts ||--o{ customer_consents : grants
  customer_contacts ||--o{ wishlists : owns
  wishlists ||--o{ wishlist_items : contains
  customer_contacts ||--o{ carts : owns
  carts ||--o{ cart_items : contains
  product_variants ||--o{ cart_items : added

  orders ||--o{ order_items : contains
  order_items ||--o{ order_item_adjustments : adjusted
  orders ||--o{ order_status_history : records
  orders ||--o{ order_notes : notes
  orders ||--o{ order_documents : documents
  orders ||--o{ policy_acceptances : accepts
  orders ||--o{ payment_attempts : attempts
  payment_attempts ||--o{ payment_transactions : results
  payment_attempts ||--o{ refunds : refunded
  refunds ||--o{ refund_events : history
  orders ||--o{ shipments : ships
  shipments ||--o{ shipment_items : contains
  shipments ||--o{ shipment_events : history
  courier_providers ||--o{ shipments : fulfils
  orders ||--o{ returns : returns
  returns ||--o{ return_items : contains
  returns ||--o{ return_status_history : records
  order_items ||--o{ return_items : returned
  orders ||--o{ reviews : reviewed
  reviews ||--o{ review_media : media

  shipping_zones ||--o{ shipping_rates : prices
  coupons ||--o{ coupon_redemptions : redeemed
  orders ||--o{ coupon_redemptions : applies
  promotions ||--o{ orders : discounts
  currencies ||--o{ exchange_rates : rates

  cms_pages ||--o{ cms_page_revisions : revisions
  homepage_sections ||--o{ banners : may_use
  faq_categories ||--o{ faq_items : groups
  notification_templates ||--o{ notification_deliveries : sends
  support_inquiries ||--o{ support_inquiry_events : history
```

## Identity and access tables (migration `0002_identity`)

| Table                       | Purpose                                                          | Notes                                                                                                                 |
| --------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `employees`                 | Staff accounts                                                   | `employee_code` and `email` are `citext` (case-insensitive unique); Argon2id hash; one `role_id`                      |
| `roles`                     | One role per employee                                            | Six system roles seeded; `is_system` marks rows the UI must not delete                                                |
| `permissions`               | Permission catalogue, mirroring `PERMISSIONS` in `@bd/contracts` | `key` is `<resource>.<action>`; `is_sensitive` drives the 2FA requirement                                             |
| `role_permissions`          | Grants                                                           | Composite primary key; `ON DELETE CASCADE` from both sides                                                            |
| `sessions`                  | Opaque staff sessions                                            | Only the SHA-256 digest is stored; `revoked_at`, `revoked_reason`, `last_used_at`; `INET` client address              |
| `password_reset_tokens`     | Single-use reset tokens                                          | Only the digest is stored; `used_at`, `expires_at`                                                                    |
| `two_factor_methods`        | TOTP enrolment                                                   | One row per employee and type; the shared secret is stored encrypted, never plaintext; `last_used_step` blocks replay |
| `two_factor_challenges`     | Single-use login/enrolment challenge                             | Only the digest is stored; purpose-bound, expiring, burned after the attempt limit                                    |
| `two_factor_recovery_codes` | Single-use recovery codes                                        | Only digests are stored; a used code is marked, not deleted                                                           |
| `login_attempts`            | Staff login history                                              | Survives employee deletion (`ON DELETE SET NULL`) so an investigation is not blinded                                  |

Additional constraints written by hand (Prisma cannot express them):

```sql
ALTER TABLE employees ADD CONSTRAINT employees_failed_login_count_check CHECK (failed_login_count >= 0);
ALTER TABLE sessions  ADD CONSTRAINT sessions_expiry_check CHECK (expires_at > created_at);
ALTER TABLE two_factor_challenges ADD CONSTRAINT two_factor_challenges_attempts_check CHECK (attempts >= 0);
```

Staff sessions and login attempts are retained for 90 days (see retention notes below); a purge job arrives with the operations phase.

## Inventory invariants (raw SQL, Phase 4)

```sql
ALTER TABLE stock_levels
  ADD CONSTRAINT stock_levels_non_negative
  CHECK (on_hand >= 0 AND reserved >= 0 AND reserved <= on_hand);

CREATE UNIQUE INDEX stock_reservations_active_per_order_item
  ON stock_reservations (order_item_id)
  WHERE status IN ('HELD');

CREATE UNIQUE INDEX payment_attempts_one_active_per_order
  ON payment_attempts (order_id)
  WHERE status IN ('INITIATED', 'PENDING', 'REQUIRES_RECONCILIATION');
```

Reservation is a single conditional statement, never a read-then-write:

```sql
UPDATE stock_levels
   SET reserved = reserved + $2, updated_at = now()
 WHERE variant_id = $1
   AND on_hand - reserved >= $2
RETURNING on_hand, reserved;
```

Zero rows affected means the quantity is unavailable. Multi-variant carts update in ascending `variant_id` order to avoid deadlocks. Movements cannot be updated or deleted by the application role.

## Translation strategy (ADR-020)

Per-locale `*_translations` tables, not locale-keyed `jsonb`. `(locale, slug)` and
`(parent_id, locale)` are unique indexes, each language has its own trigram index for
search, and a missing translation is a missing row that `resolveTranslation` falls back
from (`bn` → `en`). Bangla slugs stay in Bangla script.

## Retention notes

| Data                           | Retention (provisional — D-14)        |
| ------------------------------ | ------------------------------------- |
| Orders, invoices, refunds      | 7 years for tax/consumer records      |
| Staff sessions, login attempts | 90 days                               |
| Audit events                   | 2 years                               |
| OTP and reset tokens           | minutes; purged after expiry          |
| Inquiry content                | 2 years after resolution              |
| Abandoned carts                | 30 days                               |
| Marketing consents             | until withdrawn plus 2 years of proof |

## Phase 2 additions — audit, outbox, OTP

| Table            | Purpose                                                 | Key columns                                                                                                                            |
| ---------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `audit_events`   | Append-only trail of staff and system actions           | `occurred_at`, `actor_type`/`actor_id`, `action`, `entity_type`/`entity_id`, `metadata`, `before`, `after`, `ip_address`, `session_id` |
| `outbox_events`  | Transactional outbox for notifications and later events | `topic`, `payload`, `status` (`PENDING`/`PROCESSING`/`PROCESSED`/`FAILED`/`DEAD`), `attempts`, `available_at`, `last_error`            |
| `otp_challenges` | Phone one-time codes                                    | `phone`, `purpose`, `code_hash`, `attempts`/`max_attempts`, `expires_at`, `consumed_at`                                                |

`audit_events` rejects `UPDATE` and `DELETE` with a trigger (`audit_events_append_only`),
so history cannot be rewritten by the application. `outbox_events` is claimed with
`FOR UPDATE SKIP LOCKED`, which lets several workers run without double delivery.

## Phase 3 additions — catalog

| Table                                       | Purpose                                   | Key columns                                                                                                             |
| ------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `categories`                                | Category tree and publishing state        | `parent_id` (self, `RESTRICT`), `sort_order`, `status`, `published_at`, `deleted_at`                                    |
| `category_translations`                     | Category text per language                | `category_id`, `locale`, `name`, `slug`, `description`, SEO fields; unique `(category_id, locale)` and `(locale, slug)` |
| `brands` / `brand_translations`             | Brand record and its names                | `status`, `logo_key`, `website_url`; `(brand_id, locale)`, `(locale, slug)`                                             |
| `products`                                  | Product record, code and publishing state | `code` (citext, unique), `brand_id`, `status`, `published_at`, `created_by_id`, `updated_by_id`, `deleted_at`           |
| `product_translations`                      | Product text and SEO per language         | `name`, `slug`, `short_description`, `description`, `meta_title`, `meta_description`; unique `(locale, slug)`           |
| `product_categories`                        | Many-to-many placement, one primary       | `is_primary`; partial unique index `product_categories_one_primary`                                                     |
| `product_options` / `product_option_values` | Selectable options such as size or colour | `code` unique per product/option; translations in `product_option_translations` and `product_option_value_translations` |
| `product_variants`                          | Purchasable unit                          | `sku` (citext, unique), `price_poisha`, `compare_at_price_poisha`, `weight_grams`, `status`, `position`                 |
| `variant_option_values`                     | Which option values identify a variant    | `(variant_id, option_value_id)`                                                                                         |
| `product_media`                             | Object key and intrinsic metadata         | `storage_key` (unique), `mime_type`, `width`, `height`, `alt_en`/`alt_bn`, `position`                                   |
| `product_media_variant_links`               | Media shown for a specific variant        | `(media_id, variant_id)`                                                                                                |
| `product_revisions`                         | Snapshot written on every publish         | `revision_number` unique per product, `snapshot` (jsonb), `published_by_id`                                             |

Database invariants beyond the Prisma schema: non-negative prices, a compare-at price
never below the price, a positive weight, a category that is not its own parent, exactly
one primary category per product, and one trigram index per translated name.

## Phase 4 additions — inventory

| Table                | Purpose                                    | Key columns                                                                                                                                         |
| -------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stock_levels`       | One stock pool per variant                 | `variant_id` (unique), `on_hand`, `reserved`, `low_stock_threshold`; CHECK `on_hand >= 0`, `reserved >= 0`, `reserved <= on_hand`                   |
| `stock_movements`    | Append-only ledger of every `on_hand` move | `type`, `quantity_delta`, `on_hand_before/after`, `reserved_before/after`, `reason`, `reference`, `actor_id`; trigger rejects `UPDATE` and `DELETE` |
| `stock_reservations` | Stock claimed while an order is open       | `variant_id`, `order_item_id`, `quantity`, `status`, `expires_at`, `resolved_at`; partial unique index keeps one `ACTIVE` row per order item        |

`available = on_hand - reserved` is never stored: it is computed by the reader, so it cannot
drift from the two counters. Reservations are a separate ledger from movements — a reservation
changes only `reserved`, while shipping changes both counters and writes a `SALE` movement.
The nightly reconciliation compares `on_hand` with the sum of `quantity_delta` and `reserved`
with the sum of the `ACTIVE` reservation quantities.

## Phase 3 carry-over — significant-edit approvals

| Table                     | Purpose                            | Key columns                                                                                                                                                                                                                             |
| ------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `product_change_requests` | Queued edit to a published product | `product_id`, `status`, `summary`, `changed_fields` (text[]), `payload` (jsonb), `requested_by_id`, `reviewed_by_id`, `review_note`; partial unique index `product_change_requests_one_pending_key` keeps one `PENDING` row per product |

The live product rows are untouched while a request is `PENDING`. Approval applies the stored
payload and writes the next `product_revisions` row in the same transaction, so the version the
customer sees and the version on record cannot disagree.

## Phase 4 (continued) — restock subscriptions

| Table                   | Purpose                               | Key columns                                                                                     |
| ----------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `restock_subscriptions` | One "tell me when it is back" request | `variant_id`, `email` (citext), `locale`, `status`, `notified_at`; unique `(variant_id, email)` |

There are no customer accounts, so the address is the only identifier. A restock change marks the
matching `ACTIVE` rows `NOTIFIED` and writes one outbox notification per row.
