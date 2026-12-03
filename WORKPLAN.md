# E-commerce Website — Master Workplan (repository copy)

**Provenance.** The owner supplied the full master workplan as `CM2.md` (97,483 characters, revised baseline, v2 audit 3 Dec 2026). The verbatim attachment was not present in the workspace filesystem when this file was created, so this repository copy is a **faithful condensed restatement of every binding requirement**, not a byte-for-byte copy. Until the owner commits the verbatim `CM2.md`, this file plus `DECISIONS.md` governs implementation. See `BLOCKERS.md` (B-1).

**Project type:** medium-sized e-commerce website — customer storefront plus basic admin panel.
**Market assumption:** Bangladesh; BDT is the base and charge currency; `Asia/Dhaka` business timezone.
**Status:** Phase 1 baseline.

---

## 1. Scope lock

Two applications share one backend and one database:

1. **Customer storefront** — discovery, cart, guest checkout, online payment and COD, delivery, order tracking, returns/refunds, reviews, wishlist, newsletter, FAQ/contact, store locator, policies, Bangla/English.
2. **Basic admin panel** — dashboard, catalog, basic stock, orders, payments/refunds, delivery/couriers, coupons/promotions, homepage and content, inquiries and review moderation, staff roles, branding/settings, notifications, basic reports, audit log.

### 1.1 Explicitly out of scope — never build

Suppliers and procurement; purchase requests/orders; goods receiving; supplier invoices/payments; accounts payable; PO matching; multiple warehouses; stock transfers; in-transit stock; stocktakes/cycle counts; barcode scanning/label printing; inventory costing or valuation; financial journals/ledgers; COD settlement or remittance accounting; internal financial/profit reporting; generic approval engines; per-user permission overrides; location-scoped permissions; enterprise audit/reporting; product comparison; customer accounts; live chat; online pickup.

These are excluded from schema, API, architecture, phases, tests and documentation. A written scope change from the owner is required to add any of them.

## 2. Confirmed product behaviour

- Guest-only checkout; no customer account dashboard. Order lookup by order number plus phone OTP; order numbers not sequentially guessable; nothing personal disclosed before verification.
- Wishlist is phone+OTP, private; verified session in an HttpOnly cookie with short lifetime (D-9).
- Reviews require moderation before publishing; "verified purchase" flag linked to an order item (D-12).
- English default, Bangla supported; per-locale slugs and content.
- BDT charges; other currencies display-only estimates (D-6).
- Single-column, step-by-step checkout; policy acceptance recorded (version, time, order).
- Payment failure stays on the payment step and preserves data; no new attempt while one is pending/uncertain.
- Tracking shows verified courier events with a last-updated time; no invented live tracking.
- Transactional SMS/email; marketing requires consent, frequency caps, quiet hours and immediate unsubscribe.
- Cookie controls: accept all / reject optional / customise.
- Multiple branches in a store locator; online pickup not offered.
- Customer-facing stock shows availability plus configurable low-stock text only.

Storefront surfaces: sticky header, split hero, featured categories, best sellers, promotional collection, new arrivals, lifestyle campaign, reviews, newsletter, footer; grid 2/3/4/5 columns; PIM-style product detail with variants, variant media, zoom/fullscreen gallery, video; out-of-stock visible with purchase disabled and restock subscription; hybrid mega menu (desktop) and side drawer plus bottom nav (mobile); scheduled promotional banners with language/device variants and impression/click counts; mini-cart and cart page; seven-day cart persistence; structured address; zone-based fees and windows; policy pages; store locator with branch detail pages; FAQ, contact, About.

Admin: separate staff authentication (employee ID or email), Argon2id, sessions with revocation, rate limits, suspension, login history, mandatory 2FA for Super Admin and any role with refund/settings/staff permissions; roles with View/Create/Edit/Delete/Publish-Approve/Refund/Export permissions enforced server-side; one role per employee; initial roles Super Admin, Store Manager, Product Manager, Order Manager, Marketing & Content Manager, Support Staff. Product publishing is draft → published, with significant edits (price, title/description, variant set, media) submitted → approved/rejected while the published version stays live; routine edits publish immediately. Admin tables support search/sort/filter/pagination/bulk actions/column controls/permission-controlled export; forms support grouped sections, validation, unsaved-change warnings, previews and destructive confirmations.

## 3. Inventory model (single pool)

- One stock pool per variant (D-2). `on_hand`, `reserved`, `available = on_hand − reserved`; purchase blocked when requested quantity exceeds available.
- Reserve at order creation for prepaid and COD; release on failure/cancel/expiry; deduct `on_hand` and `reserved` on shipment; restore after eligible cancellation or approved return **after admin inspection**.
- Admin adjustments require reason, employee, timestamp, reference and before/after values; CSV bulk quantity update allowed. Adjustments that would push `on_hand` below `reserved` are rejected in the same atomic statement.
- Overselling must be impossible. Reservation uses one atomic conditional `UPDATE`, or row locks in deterministic variant-ID order; zero rows affected means unavailable. `CHECK (on_hand >= 0 AND reserved >= 0 AND reserved <= on_hand)`; `UNIQUE (order_item_id)` on active reservations.
- Low-stock threshold per variant; restock notifications only when available stock becomes positive; expired reservations released by a scheduled job; nightly ledger-vs-balance check.

## 4. Technical baseline

| Layer | Choice |
|---|---|
| Storefront / Admin | Next.js 16 + React + TypeScript (separate apps, separate origins; Node 20.9+, async request APIs) |
| Backend | NestJS 12, TypeScript, modular monolith, REST under `/api/v1` |
| Database | PostgreSQL 17 (managed-host support per D-7) |
| ORM | **Prisma 7 pinned** (`prisma@7`, `@prisma/client@7`). Prisma 8 RC must not be adopted without a logged decision and `npm view prisma dist-tags` check |
| Cache/queue | Redis 7 + BullMQ (persistence on, no eviction for queue data) |
| Search | PostgreSQL full-text + `pg_trgm` behind `SearchService`; spike in Phase 3 before adding Meilisearch/Typesense |
| UI | Tailwind CSS 4 + shared design tokens |
| Validation | Zod schemas shared between apps |
| Storage | S3-compatible object storage |
| Testing | Vitest + Playwright against real PostgreSQL |
| Delivery | Docker, GitHub Actions |

Backend modules: `auth`, `staff`, `catalog`, `media`, `inventory`, `pricing`, `cart`, `checkout`, `orders`, `payments`, `refunds`, `shipping`, `returns`, `reviews`, `wishlist`, `notifications`, `content`, `support`, `reports`, `settings`, `audit`.

Cross-cutting rules: validate at the boundary; normalize phone numbers to E.164; centralize authorization in services/policies; transactions for multi-record operations; `idempotency_keys` table for order creation, payment initiation, refunds and webhooks; transactional outbox for events/notifications; explicit state machines for orders, payments, refunds, shipments, returns and inquiries; provider adapters; money as fixed-precision decimals or integer minor units, never floats.

Design tokens: royal blue `#1D4ED8`, primary `#2563EB`, accent `#3B82F6`, tint `#DBEAFE`, background `#F8FAFC`, soft surface `#F1F5F9`, border `#E2E8F0`, muted `#64748B`, text `#0F172A`, success `#16A34A`, warning `#D97706`, error `#DC2626`, info `#0284C7`; Inter with a tested Bangla fallback; header 68px; card radius 12px; control radius 10px; badge 8px; 4px spacing unit; 1200–1440px content; WCAG 2.2 AA target.

## 5. Domain inventory

- **Identity/access:** `employees`, `roles`, `permissions`, `role_permissions`, `sessions`, `password_reset_tokens`, `two_factor_methods`, `login_attempts`.
- **Catalog/media:** `products`, `product_variants`, `product_options`, `product_option_values`, `variant_option_values`, `categories`, `product_categories`, `brands`, `product_media`, `product_media_variant_links`, `product_seo`, `product_revisions`, `restock_subscriptions`. Customer-facing text is stored per locale (translation tables or validated locale-keyed JSONB); English default with a defined Bangla fallback; per-locale slugs; admin translation-completeness view; search indexes both locales.
- **Pricing/promotions:** `currencies`, `exchange_rates`, `coupons`, `coupon_redemptions`, `promotions`, `tax_settings`. Variant price in BDT; display conversion is an estimate; totals computed server-side; applied rules and exchange-rate snapshot recorded on the order.
- **Inventory:** `stock_levels`, `stock_movements` (append-only), `stock_reservations`. Movement types `ADMIN_ADJUSTMENT`, `SALE`, `RETURN_RESTOCK`, `CANCEL_RESTOCK`, `INITIAL_IMPORT`.
- **Customers/commerce:** `customer_contacts`, `customer_consents`, `carts`, `cart_items`, `wishlists`, `wishlist_items`, `orders`, `order_items`, `order_item_adjustments`, `order_status_history`, `order_notes`, `order_documents`, `policy_acceptances`, `returns`, `return_items`, `return_status_history`, `reviews`, `review_media`, `idempotency_keys`, `outbox_events`.
- **Payments/refunds/delivery:** `payment_attempts`, `payment_transactions`, `provider_callback_events`, `refunds`, `refund_events`, `shipping_zones`, `shipping_rates`, `courier_providers`, `shipments`, `shipment_items`, `shipment_events`, `courier_webhook_events`.
- **Content/marketing/support:** `cms_pages`, `cms_page_revisions`, `homepage_sections`, `banners`, `banner_daily_stats`, `navigation_items`, `faq_categories`, `faq_items`, `branches`, `newsletter_subscriptions`, `notification_templates`, `notification_deliveries`, `support_inquiries`, `support_inquiry_events`, `settings`, `audit_events`.

## 6. State machines and workflow rules

**Order:** `AWAITING_PAYMENT → PLACED → CONFIRMED → PROCESSING → PACKED → SHIPPED → DELIVERED`, plus `DELIVERY_FAILED` (re-attempt → `SHIPPED`, or → `CANCELLED` once goods are received and the restock decision is recorded) and `CANCELLED` with reason. Payment, refund, shipment and return states are separate; the order exposes derived `payment_status`, `return_status`, `refund_status`.

**Payment attempt:** `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `CANCELLED`, `EXPIRED`, `REQUIRES_RECONCILIATION`. **Order payment summary:** `UNPAID`, `PAID`, `COD_PENDING`, `COD_COLLECTED`, `PARTIALLY_REFUNDED`, `REFUNDED`, `REQUIRES_RECONCILIATION`.

**Return:** `REQUESTED`, `APPROVED`, `REJECTED`, `RECEIVED`, `INSPECTED`, `CLOSED`, `CANCELLED`. **Refund:** `REQUESTED`, `SUBMITTED`, `SUCCEEDED`, `FAILED`, `MANUAL_PENDING`, `MANUAL_PAID`. **Shipment:** `CREATED`, `PICKUP_PENDING`, `PICKED_UP`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, `DELIVERY_FAILED`, `RETURNING`, `RETURNED_TO_SELLER`, `CANCELLED`.

Payment is successful only after server-to-server verification matching order reference, amount and currency; browser redirects and callbacks are hints. At most one active attempt per order (partial unique index on `INITIATED`/`PENDING`/`REQUIRES_RECONCILIATION`); `UNIQUE (provider, provider_transaction_id)`; idempotent replay-safe webhooks; polling for pending attempts; refunds limited to captured amount under a row lock with a unique idempotency key; COD `COD_PENDING` until `COD_COLLECTED`.

Checkout: validate cart → contact → address/zone coverage → shipping → payment → review/policy → create order + reserve stock + create attempt in one transaction → redirect/host COD → verify server-side → confirmation. Duplicate submission creates no duplicate order; a cart never reserves stock.

Returns: OTP-verified request with item/quantity, reason and images → admin approve/reject → pickup or drop-off → receive and inspect → refund or replacement (replacement is a staff-created manual order) → notify. Restock only after inspection; refund amount derives from `order_item_adjustments` and prior refunds.

## 7. Security, privacy and legal baseline

OWASP ASVS L2 as a verification target, OWASP Top 10 as a checklist. Staff auth separate; Argon2id; HttpOnly/SameSite cookies; session rotation; rate limiting on login/reset/OTP/lookup; no account enumeration. Deny by default; backend enforcement; IDOR tests on every customer lookup. OTP throttling by phone + device + IP; daily SMS cost cap with alerting; OTP expiry and attempt limits. HTTPS everywhere; encrypted backups; secrets in a secrets manager or environment injection; payment/messaging credentials never in the database or admin UI. Redact OTPs, passwords, tokens and personal data from logs; retention/deletion rules (D-14). Protect against XSS, CSRF, SSRF, SQL injection, IDOR, mass assignment and upload abuse; validate uploads by content, reject SVG, re-encode and strip EXIF/GPS; store outside executable paths. Separate storefront/admin origins with an explicit CORS allow-list. Payment card data never touches the application (hosted pages/redirects only).

Audit: append-only records the application role cannot update/delete — staff login/logout and failures, role/permission changes, price changes, stock adjustments, order status changes and cancellations, refund/payment overrides, coupon changes, settings changes, exports, content publishing — with who, what, when, IP/session and old/new values, minimised.

Backups: automated with PITR if affordable, encrypted off-site copy, object-storage versioning, documented restore procedure, scheduled drills (RPO/RTO per D-15).

Bangladesh legal items requiring a qualified local lawyer: Personal Data Protection Act 2026 (confirm on bdlaws.minlaw.gov.bd), Digital Commerce Operation Guidelines 2021 (Bangla terms, delivery windows, advance-payment limits, refund timelines), DBID/trade licence/BIN/VAT and gateway prerequisites, published business identity and policies.

Supply chain: pin GitHub Actions to full commit SHAs; least-privilege workflow permissions; no `pull_request_target` with untrusted code; frozen lockfile installs; install scripts disabled unless allow-listed; roughly 7-day minimum release age for new dependencies; publisher/repository review for new packages; pin scanner binaries by digest; secret scanning and push protection; dependency updates with cooldown; SBOM in CI.

## 8. Phases and gates

1. **Foundation** — monorepo, standards, environments, CI, test harness, ADRs, threat model, ERD and state-machine documents, provider/legal packs. *(Complete — see `PROGRESS.md`.)*
2. **Auth, admin access, infrastructure** — staff auth, roles/permissions, 2FA, audit, settings, notification foundation with OTP throttling and cost cap, admin shell, locale infrastructure.
3. **Catalog and storefront** — categories, brands, products, options/variants, media, BDT pricing with display conversion, SEO, publishing review flow, storefront home/listing/detail/search, cookie centre, technical SEO and Core Web Vitals.
4. **Inventory** — stock levels, movements, reservations, atomic operations, admin adjustments and CSV, low-stock alerts, restock subscriptions, expiry and reconciliation jobs.
5. **Cart, checkout, orders, coupons** — seven-day carts, server revalidation, coupons, guest contact and OTP, zones/rates, idempotent order creation, snapshots, policy acceptance, COD, order lookup, wishlist, confirmation, admin orders and documents.
6. **Payments** — adapter contract, sandbox, attempts/transactions, verify-first callbacks, idempotency/replay protection, polling and recovery, retry UI, admin refunds, reconciliation list.
7. **Courier and tracking** — adapter, sandbox, shipment creation/cancellation, normalised events, authenticated webhooks, sale deduction at shipment, failure/return handling, customer tracking, manual fallback.
8. **Returns, refunds, notifications** — configurable rules, OTP request with images, review/inspection/restock, partial/full refund math and due dates, manual payouts, document snapshots, full bilingual notification set with delivery history.
9. **Content, reviews, inquiries, reports** — homepage section builder, banners with scheduling and stats, navigation, FAQ, branches and map, newsletter, review moderation, inquiries with OTP for sensitive requests, dashboard and reports with permission-controlled CSV, branding and settings.
10. **Testing, security, deployment, launch readiness** — threat-model review, scans, ASVS self-assessment, IDOR/access-control tests, payment/webhook security, concurrency and load tests, accessibility and Bangla checks, device matrix, restore drill, rollback rehearsal, runbooks, UAT script, import tooling, launch-readiness report.

**Phase gate (never skipped):** acceptance criteria verified by real tests/commands; format, lint, typecheck, unit, integration and build pass; migrations apply to a fresh database with a rollback/forward-recovery plan; real PostgreSQL used for transaction-sensitive tests; security checks pass; no open critical/high finding; no out-of-scope feature; docs and tracking files updated; independent supervisor pass; verified commit pushed when access exists; phase report and review evidence committed.

## 9. Decisions requiring owner input

D-1 reservation point/TTL/release · D-2 single stock pool · D-3 cancellation rights · D-4 return eligibility/window/exclusions · D-5 COD refund method and beneficiary verification · D-6 display currencies · D-7 hosting region/PostgreSQL/budget · D-8 tax/VAT treatment and invoice format · D-9 verified-session lifetime · D-10 COD policy and cap · D-11 email mandatory at checkout · D-12 review eligibility · D-13 gateway and courier selection · D-14 retention and data-subject requests · D-15 RPO/RTO · D-16 SMS/email providers, sender ID, domain · D-17 map provider and licensing · D-18 legal identity, DBID/BIN/trade licence, policy texts · D-19 catalog and opening-stock data source.

Recommended defaults are applied provisionally where safe (see `DECISIONS.md`); facts that require real-world input stay configurable and are listed in `OWNER_ACTIONS.md`.

## 10. Definition of Ready / Done

**Ready:** user-visible behaviour described; business rules explicit; data and API changes understood; authorization known; failure/retry behaviour considered; acceptance criteria testable; external dependencies identified.

**Done:** code reviewed; typecheck, lint and tests pass; migrations included and tested; API docs updated; authorization and validation tested; loading/empty/error/success states; logs and audit appropriate; no secrets or sensitive values exposed; accessibility and responsiveness checked; acceptance criteria pass; docs updated; no known critical defect.

## 11. Agent rules (canonical: `AGENTS.md`)

Rules P1–P15 — source of truth and scope lock, autonomy without routine approval, GitHub delivery, persistent supervisory governance, capability discovery, repository inspection and memory, phase loop, mandatory phase gate, hard stops, invariants, UI/UX quality, final delivery, untrusted content, verification tiers (T0–T3), and session discipline — are reproduced in `AGENTS.md` and are binding on every agent working in this repository.
