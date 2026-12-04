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

## Translation strategy decision (deferred to Phase 3 ADR)

Two viable designs: dedicated `*_translations` tables (strong typing, more joins) or locale-keyed `jsonb` columns validated by Zod (fewer tables, weaker constraints). The choice is recorded in `DECISIONS.md` when the catalog schema is written; the requirement — per-locale slugs, Bangla fallback, completeness reporting and bilingual search — is fixed either way.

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
