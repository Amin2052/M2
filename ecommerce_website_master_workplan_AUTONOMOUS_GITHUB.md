# E-commerce Website — Master Workplan

**Project type:** Medium-sized e-commerce website (customer storefront + basic admin panel)
**Document purpose:** Build-ready product, engineering, implementation, testing, and launch plan
**Primary market assumption:** Bangladesh, with BDT as the base and payment currency and `Asia/Dhaka` as the business time zone
**Document status:** Revised baseline (website-only scope). Items marked **Decision D-n** or "to confirm" must be resolved with real business, provider, or legal input before the related module is built or launched.

> **Scope statement.** This project is an e-commerce website with a practical admin panel for operating an online store. It is **not** an ERP, warehouse management system, procurement platform, or accounting application, and none of those capabilities may be added, implied, or "prepared for" by an implementer without a written scope change. Section 2.2 lists what is excluded so that no implementer builds it by accident.

---

## 1. How to use this document

Use this file as the source of truth when working with another AI model or development team.

1. Give the AI model this entire document before asking it to design or implement a module.
2. Work in small, reviewable milestones, never the whole application at once.
3. Require the AI to inspect the existing repository before changing files.
4. Require migrations, tests, documentation, and acceptance criteria for every meaningful feature.
5. Do not accept placeholder integrations as production-ready.
6. Do not let an AI silently change architecture, business rules, security controls, or confirmed product behavior.
7. **Autonomous mode (owner is unavailable).** The owner will not be at the computer while the agent works. When a decision is marked **Decision D-n**, or any problem or approval question arises, the agent does not stop and wait. It researches online (official documentation first), compares options, chooses the best one under the Decision Protocol in Appendix C, records it in `DECISIONS.md` as **AUTO-DECIDED (provisional)**, and continues. The owner reviews provisional decisions later. Autonomy never extends to the Hard Stops in Appendix C: never invent credentials, merchant eligibility, legal rules, prices, provider contracts, or business data; use sandbox or mock adapters instead and log what the owner must do.
8. **Automatic phase progression.** When a phase meets every item in its Acceptance criteria and the Phase Gate in Appendix C, the agent starts the next phase automatically without asking. Phase 10 ends with a launch-readiness report; production launch itself always needs the owner.

### Required working rules for the AI developer

- Inspect the repository and report its state first.
- Maintain `DECISIONS.md` (architecture decisions, including AUTO-DECIDED provisional ones), `TASKS.md` (status, dependencies), `PROGRESS.md` (resume point), `OWNER_ACTIONS.md` (things only the owner can do), and `BLOCKERS.md`.
- Before coding, state intended files, data-model changes, API changes, and tests.
- Use migrations; never alter production schema by hand.
- Never place secrets in source, prompts, client bundles, logs, or committed `.env` files.
- Never trust client-submitted price, discount, stock, permission, payment, or order-status values.
- Add tests for authorization, validation, concurrency, failure handling, and business invariants.
- Do not claim completion until acceptance criteria and tests pass.
- Prefer simple, maintainable solutions over microservices or infrastructure complexity.

---

# Part I — Product definition

## 2. Product vision and scope

### 2.1 Objective

Two web applications sharing one backend and one database:

1. **Customer storefront** — product discovery, cart, guest checkout, online payment and Cash on Delivery (COD), delivery information, order tracking, returns/refund requests, reviews, wishlist, newsletter, FAQ/contact, store locator, policies.
2. **Basic admin panel** — the functions needed to run the online store: dashboard, catalog, basic stock quantities, orders, payments/refunds, delivery/couriers, coupons/promotions, homepage and content, inquiries and review moderation, basic staff accounts with roles, branding/settings, notifications, and basic reports.

### 2.2 Explicitly out of scope

The following are **excluded** from the schema, API, architecture, phases, tests, and documentation. Do not build them:

- Suppliers, procurement, purchase requests/orders, goods receiving workflows, supplier invoices, supplier payments, accounts payable, purchase-order matching.
- Multiple warehouses, stock transfers, in-transit stock, stocktakes/cycle counts, barcode scanning/label printing.
- Inventory costing (FIFO/weighted average), landed cost, inventory valuation.
- Financial journals, accounting ledgers, COD settlement/courier remittance accounting, financial/profit reporting for internal management.
- Generic approval engines, advanced employee administration (per-user permission overrides, location-scoped permissions), enterprise audit/reporting.

If the business later needs any of these, handle it as a separate project.

### 2.3 Confirmed customer experience

- Guest-only checkout; no customer account dashboard.
- Checkout collects contact details, delivery address, shipping selection, payment selection, review, and confirmation.
- Order lookup uses order number plus phone OTP verification. Never reveal personal or order data from an unverified lookup. Order numbers must not be guessable from a sequence alone.
- Wishlist is phone-number based with OTP verification; private, not shareable. The verified session uses an HttpOnly cookie with a short, defined lifetime (**Decision D-9** for exact duration).
- Product comparison is excluded.
- Reviews may be submitted by customers and stay unpublished until staff moderation.
- Bangla and English; English is the default.
- Multiple admin-enabled display currencies. **BDT is the base and charge currency.** Other currencies are display-only estimates unless a verified payment provider supports charging in that currency (**Decision D-6**).
- Newsletter uses single opt-in after explicit marketing consent.
- Cookie controls: accept all, reject optional, customize.
- Checkout shows a linked Terms & Conditions notice; a configurable mandatory acceptance checkbox must be supported if legal review requires it. Record the policy version, time, and order when accepted.
- Checkout is single-column and step-by-step.
- Payment failure recovery stays on the payment step and preserves checkout data. No new charge attempt while a prior attempt is pending or uncertain.
- Order confirmation is detailed.
- Tracking shows verified courier updates with a last-updated time; do not promise live updates the courier does not supply.
- Important transactional updates go by SMS and email where verified contact details exist. Whether email is mandatory at checkout is **Decision D-11**.
- Marketing messages require consent, are frequency-capped, respect quiet hours, and honor unsubscribe immediately.
- No live chat. Provide contact form, FAQ, WhatsApp, phone, and email.
- Contact form: general inquiries use anti-spam protection; order-related or sensitive requests require phone OTP.
- Multiple physical branches are shown in a store locator; **online pickup is not offered**.
- Customer-facing availability does not expose internal stock quantities beyond configurable low-stock messaging.

### 2.4 Confirmed storefront capabilities

- Homepage: sticky header, split hero, featured categories, best sellers, promotional collection, new arrivals, lifestyle campaign, reviews, newsletter, footer.
- Search by name, SKU, brand, category, keywords, supported attributes; suggestions, recent/popular searches, typo tolerance, filters, sorting; grid-only results.
- Product grid: 2 columns mobile, 3 tablet, 4 desktop, 5 wide desktop.
- Product detail: variant selection, variant-specific media, price, availability, quantity, add-to-cart, wishlist, restock notification.
- Gallery: desktop thumbnails, zoom, fullscreen; mobile swipe; video where configured.
- Variants have their own SKU, price, stock, image, availability.
- Stock messaging: general availability plus configurable low-stock text (e.g. "Only 4 left").
- Out-of-stock products stay visible with purchase disabled; customers can subscribe to a restock notification per variant.
- Desktop: hybrid mega menu/dropdown. Mobile: side drawer and bottom navigation (Home, Categories, Wishlist, Cart).
- Promotional banners rotate automatically, respect campaign dates and language/device variants, pause on hover/focus, support swipe and reduced motion, and track impressions/clicks.
- Mini-cart plus full cart page. Cart persists for up to seven days of inactivity; saved carts do not reserve stock and are revalidated at checkout.
- Address uses structured region/district/area plus street address and delivery instructions.
- Delivery fees and estimated windows come from admin-managed zones.
- Footer: business info, shopping, support, company, policies, newsletter, social links, payment icons, copyright.
- Pages: About, Contact, FAQ, privacy, terms, return/refund, shipping/delivery, cookie, payment policies.
- Store locator: branch markers, search, cards, hours, contact, directions, branch detail pages (informational only).

### 2.5 Confirmed admin capabilities (basic store administration)

- Dedicated staff authentication, separate from customers: login by employee ID or registered email plus password; password recovery; session management and revocation; rate limiting; account suspension; login history.
- **Two-factor authentication is mandatory** for Super Admin and any role holding refund, settings, or staff-management permissions; optional for others.
- Roles with permissions (no per-user overrides). One role per employee. Initial roles: Super Admin, Store Manager, Product Manager (includes stock updates), Order Manager, Marketing & Content Manager, Support Staff. Roles are editable by Super Admin.
- Permission actions: View, Create, Edit, Delete, Publish/Approve (products, reviews), Refund, Export. All enforced by the backend; UI hiding is only a convenience.
- Modules: dashboard; products/categories/variants/brands; basic stock; orders/payments/refunds/invoices; shipping zones and couriers; returns; coupons and promotions; homepage banners and content; customer inquiries; review moderation; customers (contact records, consents); notifications and templates; staff and roles; website branding and settings; basic reports; audit log (read-only).
- Product creation sections: Basic Information, Variants, Images/Media, Pricing, Stock, Shipping, SEO, Publishing.
- Product publishing: draft → published, or (when a product edit is "significant") submitted → approved/rejected with feedback while the published version stays live. Significant edits are price, title/description, variant set, and media. This is a product-specific status flow, not a generic approval engine. Routine edits (e.g. SEO text) publish immediately per permission.
- Admin tables support search, sort, filters, pagination, page size, bulk actions where useful, column controls, export (permission-controlled), responsive layout.
- Admin forms support grouped sections, validation, unsaved-change warning, draft handling, image previews, destructive confirmation.
- Admin notifications: in-app and email for critical order, payment, and low-stock events.
- Audit log (Section 9.5) is limited to essential records.

### 2.6 Basic inventory behavior (e-commerce stock, not warehouse management)

- **One stock pool per variant** (single location). **Decision D-2:** confirm this; if orders must ship from several physical locations, that is a scope change to be decided explicitly, not assumed.
- Each variant stores `on_hand` and `reserved`; `available = on_hand − reserved`.
- Purchase is blocked when requested quantity exceeds available.
- Reserve stock at order creation (default policy below), release on failure/cancel/expiry, deduct on shipment, restore after eligible cancellations or approved returns (after admin inspection).
- Authorized admins can adjust stock with a reason, employee, timestamp, reference, and before/after quantity. Bulk quantity update by CSV is allowed in the admin.
- Overselling must be impossible under concurrent purchases (Section 5.4).
- Low-stock threshold per variant with admin alert; restock notifications are sent only when available stock becomes positive.

---

# Part II — Technical baseline

## 3. Technology stack

| Layer | Choice | Notes |
|---|---|---|
| Storefront | Next.js + React + TypeScript | SEO-friendly; start on the current LTS (Next.js 16 at time of review; version 15 gets security fixes only until 31 Jan 2027) |
| Admin | Next.js + React + TypeScript | Separate app, separate origin |
| Backend | NestJS + TypeScript | Modular monolith, REST |
| Database | PostgreSQL 17 or 18 | Choose per managed-host support (**Decision D-7**) |
| ORM | Prisma | Prisma 7 (long-term support) unless Prisma 8 is GA at project start; partial unique indexes, CHECK constraints, and row locking are written as raw SQL migrations/queries |
| Cache/queue | Redis + BullMQ | Rate limiting, OTP throttling, background jobs; configure persistence and no-eviction for queue data |
| Search | PostgreSQL full-text + `pg_trgm` | Behind a `SearchService` interface; see Section 3.4 |
| Styling | Tailwind CSS + shadcn/ui | Shared design tokens |
| Forms/validation | React Hook Form + Zod | One schema source shared with the API |
| API contract | OpenAPI | Generated documentation |
| Object storage | S3-compatible | Product media, review/return images, invoices |
| Testing | Vitest/Jest + Playwright | Real PostgreSQL in tests |
| Deployment | Docker | Reproducible environments |
| CI/CD | GitHub Actions or equivalent | Lint, test, build, deploy |
| Monitoring | Error tracking + metrics + structured logs | Provider TBD |

Verify exact versions at project initialization (Node.js LTS, Next.js, NestJS, Prisma, PostgreSQL, Redis) and record them in `DECISIONS.md`. Do not pin to an outdated version because it appears here. Keep dependencies patched on a regular cadence; Next.js ships security releases frequently.

### 3.1 Architecture choice

**Modular monolith.** One backend deployment with strict module boundaries. Extract a module into a service only on measured need.

Backend modules: `auth`, `staff`, `catalog`, `media`, `inventory`, `pricing` (currency, tax, coupons), `cart`, `checkout`, `orders`, `payments`, `refunds`, `shipping`, `returns`, `reviews`, `wishlist`, `notifications`, `content` (CMS, banners, FAQ, branches), `support`, `reports`, `settings`, `audit`.

```text
/
  apps/
    storefront/
    admin/
    api/
    worker/
  packages/
    ui/  design-tokens/  contracts/  validation/  config/  shared/
  docs/
    architecture/  api/  workflows/  operations/  integrations/
  infrastructure/
    docker/  ci/  deployment/
  scripts/
```

The worker runs from the same codebase as the API but as a separate process/container.

```mermaid
flowchart LR
  C[Customer] --> EDGE[CDN + WAF]
  EDGE --> SF[Storefront - Next.js]
  S[Staff] --> ADM[Admin - Next.js]
  SF --> API[API - NestJS modular monolith]
  ADM --> API
  API --> PG[(PostgreSQL)]
  API --> RD[(Redis)]
  API --> OBJ[(Object storage)]
  PG -->|outbox| WK[Worker]
  WK --> RD
  WK --> OBJ
  WK --> PAY[Payment gateway]
  WK --> COU[Courier]
  WK --> MSG[SMS / Email]
  PAY -->|callback = hint| API
  COU -->|webhook| API
```

### 3.2 Infrastructure that is justified (and what is not)

| Component | Why it is needed |
|---|---|
| CDN and basic WAF/edge rate limiting | Image-heavy storefront on mobile networks; protection against OTP/enumeration abuse |
| Image processing in the worker | Resize, re-encode, strip metadata; avoids heavy runtime image optimization on the app server |
| Cache invalidation | Price/stock/content changes must refresh cached storefront pages (tag-based revalidation triggered by API events) |
| Outbox table + relay | Prevents losing notifications/events when an enqueue fails after a database commit |
| Redis + BullMQ | OTP/notification delivery, retries, payment-status polling, reservation expiry, image jobs |

Not included: separate search cluster (unless Section 3.4 spike fails), message brokers, microservices, connection pooler (add only if the managed database's connection limit is reached), data warehouse.

### 3.3 Frontend and backend rules

Frontend:
- TypeScript strict mode. Shared design tokens and components; storefront and admin keep distinct navigation and workflows.
- Server-render SEO-relevant storefront pages.
- Accessible semantic HTML, keyboard-operable controls, WCAG 2.2 AA target, reduced-motion support.
- Mobile-first storefront; desktop-first, tablet-capable admin.
- Server state through a consistent query/cache layer; never treat local state as the source of truth for business records.
- No sensitive data in local storage. Loading, empty, error, success, and permission-denied states on every data-driven screen.

Backend:
- REST under `/api/v1`. Validate every request at the boundary; normalize phone numbers to E.164 (Bangladesh format).
- Centralize authorization and business rules in services/policies.
- Database transactions for multi-record operations.
- **Idempotency:** an `idempotency_keys` table (scope, key, request hash, stored response, expiry) for order creation, payment initiation, refunds, and webhook processing. Redis alone is not sufficient.
- **Outbox:** events and notifications are written in the same transaction as the business change, then relayed to the queue.
- Explicit state machines for orders, payments, refunds, shipments, returns, and support inquiries. Never trust status values from the browser.
- External providers sit behind adapters.

### 3.4 Search

Required behavior: name/SKU/brand/category/keyword/attribute search, suggestions, typo tolerance, Bangla and English. Start with PostgreSQL full-text search plus `pg_trgm` behind a `SearchService` interface. In Phase 3, run a short relevance spike with real Bangla and English (including transliterated) queries. Only if it fails acceptance, adopt a lightweight search engine (e.g. Meilisearch or Typesense; Bangla support must be verified in the spike). Record the outcome in `DECISIONS.md`.

---

# Part III — Design system and experience

## 4. Shared visual identity

### 4.1 Design tokens

| Token | Value |
|---|---|
| Royal blue | `#1D4ED8` |
| Primary | `#2563EB` |
| Accent | `#3B82F6` |
| Tint | `#DBEAFE` |
| White | `#FFFFFF` |
| Background | `#F8FAFC` |
| Soft surface | `#F1F5F9` |
| Border | `#E2E8F0` |
| Muted text | `#64748B` |
| Primary text | `#0F172A` |
| Success | `#16A34A` |
| Warning | `#D97706` |
| Error | `#DC2626` |
| Info | `#0284C7` |

- Font: Inter with a visually tested Bangla-capable fallback.
- Header height 68px; card radius 12px; button/input radius 10px; badge radius 8px; spacing unit 4px; content width 1200–1440px.
- Consistent focus, disabled, hover, loading, and error states; WCAG 2.2 AA contrast; reduced motion respected.

### 4.2 Storefront pages

Homepage; category listing; search results; product detail; cart; checkout; order confirmation; order tracking; wishlist access; return request and return tracking; restock notification subscription; store locator and branch detail; contact; FAQ; About; policy pages; promotional/landing pages; error/empty/offline states.

### 4.3 Admin navigation

- Dashboard
- Catalog: Products, Categories, Brands, Variants
- Orders: All Orders, Payments, Invoices, Returns, Refunds
- Stock: Stock levels, Adjustments history, Low-stock alerts
- Shipping: Zones and rates, Couriers, Shipments
- Marketing: Coupons, Promotions, Newsletter
- Customers: Contact records, Wishlists, Reviews, Inquiries
- Storefront: Homepage sections, Pages, Banners, Navigation, FAQ, Branches
- Reports: Sales, Orders, Products, Stock, Coupons
- Staff: Users, Roles
- Settings: Business, Branding, Language, Currency, Payments, Delivery, Notifications, Security
- Audit log

Role-based navigation hides inaccessible areas only as a usability feature; the backend is the security boundary.

---

# Part IV — Domain model and data architecture

## 5. Database design plan

The exact schema must be produced and reviewed (ERD in `docs/architecture/database-erd.md`) before feature implementation. The following is the required domain inventory, not a final SQL schema. Money uses fixed-precision decimals or integer minor units, never floating point.

### 5.1 Identity and access
`employees`, `roles`, `permissions`, `role_permissions`, `sessions`, `password_reset_tokens`, `two_factor_methods`, `login_attempts`.

Rules: separate from customer identity; least privilege; deny by default; permission checks on every protected action; suspension and session revocation; server-side enforcement of "no self-approval" only where the product-edit review flow applies.

### 5.2 Catalog and media
`products`, `product_variants`, `product_options`, `product_option_values`, `variant_option_values`, `categories`, `product_categories`, `brands`, `product_media`, `product_media_variant_links`, `product_seo`, `product_revisions` (pending significant edits), `restock_subscriptions`.

Rules: unique SKU; unique option combination per product; variant-specific price, media, and stock; optional plain `gtin` text field (no barcode generation or scanning); the published version stays live while a significant edit awaits review; media stored in object storage with metadata in the database; validate image type, dimensions, size, and content.

### 5.3 Pricing, currency, promotions
`currencies`, `exchange_rates` (source, valid-from; used for display), `coupons`, `coupon_redemptions`, `promotions` (simple rules: percentage/fixed/free-shipping, date window, minimum order, product/category targeting, usage limits), `tax_settings`.

Rules: variant price stored in BDT (plus optional compare-at price); displayed conversions are estimates; never silently change the final charge currency or amount; compute discounts, tax, shipping, and totals on the server; record the applied pricing rules and exchange-rate snapshot on the order; enforce price floors and coupon eligibility. Tax/VAT treatment (inclusive vs exclusive, rate) is **Decision D-8**.

### 5.4 Basic inventory
`stock_levels` (variant: `on_hand`, `reserved`, `low_stock_threshold`), `stock_movements` (append-only: variant, quantity delta, type, reason, reference, employee/system, before/after, timestamp), `stock_reservations` (order item, quantity, status, `expires_at`).

Movement types: `ADMIN_ADJUSTMENT`, `SALE` (on shipment), `RETURN_RESTOCK`, `CANCEL_RESTOCK`, `INITIAL_IMPORT`. Reservation lifecycle changes adjust `reserved` and are recorded on the reservation.

Concurrency rules:
- Reserve with a single atomic conditional statement (e.g. `UPDATE stock_levels SET reserved = reserved + :qty WHERE variant_id = :id AND on_hand - reserved >= :qty`), or row locks taken in a deterministic variant-ID order. Zero rows affected means unavailable.
- `CHECK (on_hand >= 0 AND reserved >= 0 AND reserved <= on_hand)`; `UNIQUE (order_item_id)` on active reservations.
- A scheduled job releases expired reservations. A nightly check compares `stock_levels` against the sum of movements and open reservations and alerts on mismatch.
- Movements cannot be updated or deleted by the application role.

### 5.5 Customers and commerce
`customer_contacts` (normalized phone, optional email, phone-verification state), `customer_consents` (by purpose and channel), `carts`, `cart_items`, `wishlists`, `wishlist_items`, `orders`, `order_items` (product, variant, SKU, name, price snapshot), `order_item_adjustments` (per-line discount, tax, and shipping share, used for refund math), `order_status_history`, `order_notes`, `order_documents` (confirmation, receipt, invoice, credit note snapshots), `policy_acceptances`, `returns`, `return_items`, `return_status_history`, `reviews`, `review_media`, `idempotency_keys`, `outbox_events`.

Rules: guest checkout is the default; never expose customer data from an order number alone; avoid revealing whether a phone has a wishlist or order; consent stored by purpose and channel; order snapshots survive later product, price, or address changes; reviews are linked to the order item when possible so "verified purchase" can be shown (**Decision D-12** whether unverified reviews are allowed); review moderation records status, moderator, time, and reason.

### 5.6 Payments, refunds, delivery
`payment_attempts`, `payment_transactions`, `provider_callback_events`, `refunds`, `refund_events`, `shipping_zones`, `shipping_rates`, `courier_providers`, `shipments`, `shipment_items`, `shipment_events`, `courier_webhook_events`.

Rules:
- Separate order, payment, shipment, return, and refund state.
- **Verify-first:** a payment is successful only after a server-to-server verification with the provider (query/validation API), including matching order reference, amount, and currency. Browser redirects and callbacks are hints that trigger verification.
- At most one active attempt per order, enforced by a partial unique index on statuses `INITIATED`, `PENDING`, `REQUIRES_RECONCILIATION`.
- `UNIQUE (provider, provider_transaction_id)`; callback/webhook events unique by provider event key; processing is idempotent, replay-safe, and handles delayed or out-of-order events.
- A scheduled job polls the provider for `PENDING` attempts until resolved.
- Refund total per payment can never exceed the captured amount: compute under a row lock on the payment, and require a unique idempotency key per refund.
- COD: the payment is `COD_PENDING` until delivery; `COD_COLLECTED` is recorded when the courier reports cash collection or an authorized admin marks it. Courier remittance accounting is out of scope.
- Keep provider request/response data only as permitted, redacting sensitive values.

### 5.7 Content, marketing, support, notifications
`cms_pages`, `cms_page_revisions`, `homepage_sections`, `banners`, `banner_daily_stats`, `navigation_items`, `faq_categories`, `faq_items`, `branches` (public store-locator data and hours), `newsletter_subscriptions`, `notification_templates`, `notification_deliveries`, `support_inquiries`, `support_inquiry_events`, `settings`, `audit_events`.

Rules: CMS sections use predefined templates, not executable code; draft/publish with revision restore; marketing consent is separate from transactional messaging; unsubscribes honored promptly; sensitive or order-specific inquiries require OTP-verified access; inquiries are assigned manually (no automatic assignment rules).

---

# Part V — Business workflows and state machines

## 6. Order lifecycle

Order status (fulfillment lifecycle only):

```text
AWAITING_PAYMENT   prepaid order created, payment not yet verified
PLACED             payment verified, or COD accepted
CONFIRMED
PROCESSING
PACKED
SHIPPED
DELIVERED
DELIVERY_FAILED    courier could not deliver; goods returning
CANCELLED          with reason (customer, admin, payment expired/failed, out of stock)
```

Payment, shipment, return, and refund are separate state machines. The order shows derived summary flags (`payment_status`, `return_status`, `refund_status`) computed from those records, not a duplicate status enum.

### 6.1 Payment states
Payment attempt: `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `CANCELLED`, `EXPIRED`, `REQUIRES_RECONCILIATION`.
Order payment summary: `UNPAID`, `PAID`, `COD_PENDING`, `COD_COLLECTED`, `PARTIALLY_REFUNDED`, `REFUNDED`, `REQUIRES_RECONCILIATION`.

Rules: a timeout does not prove failure; if status is uncertain, query the provider or await verified confirmation before allowing a new charge; use idempotency keys and unique provider transaction IDs; never mark paid from a frontend return URL; amount or currency mismatch moves the attempt to `REQUIRES_RECONCILIATION`, never to `SUCCEEDED`.

### 6.2 Checkout workflow

1. Cart validation.
2. Contact details (name, phone; email per D-11).
3. Delivery address and zone coverage check.
4. Shipping method with server-calculated fee.
5. Payment method (COD availability and limits per D-10).
6. Review order, policy links, final amount and currency.
7. Create order, reserve stock, and create the payment attempt in one transaction, idempotently.
8. Redirect to the gateway or accept COD.
9. Verify server-side.
10. Show detailed confirmation and send transactional notifications.

Requirements: single column; step progress; compact expandable order summary; final total repeated before submission; entered details preserved through payment retry; duplicate submission creates no duplicate order; price, coupon, delivery fee, coverage, and stock revalidated at submission; a cart alone never reserves stock.

### 6.3 Stock reservation policy (**Decision D-1**, recommended default)

- Order creation reserves stock for both prepaid and COD orders.
- Prepaid: reservation expires after a configurable TTL (recommended 15–30 minutes). While the payment is `PENDING` or uncertain, the reservation is held until the status is resolved. On failure/expiry the order becomes `CANCELLED` (reason payment failed/expired) and stock is released.
- If a payment is verified after the reservation expired: try to re-reserve; if stock is gone, move to `REQUIRES_RECONCILIATION` and offer the admin a refund action.
- COD: the reservation holds until the order ships (converted to a sale), is cancelled, or fails delivery.
- Shipment converts the reservation to a sale (`on_hand` and `reserved` both decrease).
- Cancellation before shipment releases stock. Delivery failure or approved returns restore stock only after an admin marks the goods as received and sellable.
- Cancellation rights per order status (customer-initiated vs admin-only) are **Decision D-3**.

### 6.4 Delivery availability

Orders are accepted only for destinations covered by an active shipping zone; the fee and estimated window come from the zone. No location-allocation logic exists because stock is a single pool.

### 6.5 Returns and refunds

Customer flow:
1. Customer provides the order number and verifies phone OTP.
2. Selects an eligible item and quantity, reason, optional images.
3. Submits and receives a reference.
4. Admin approves or rejects with a reason.
5. Return pickup or drop-off is arranged where applicable.
6. Admin records receipt and inspection (sellable / not sellable).
7. Refund or replacement decision is recorded.
8. Refund runs through the provider adapter, or is recorded as a manual payout where policy permits (COD orders typically need a manual payout; method and beneficiary verification are **Decision D-5**).
9. Customer is notified at each status change.

Rules: eligibility windows and exclusions are configurable after business/legal review (D-4); partial item/quantity returns supported; restock only after inspection; refund amount derives from `order_item_adjustments` and prior refunds; total refunds never exceed the captured amount; refund history is immutable; refund timelines may be legally constrained (see Section 9.6) and the system must track a due-date per refund.

Return states: `REQUESTED`, `APPROVED`, `REJECTED`, `RECEIVED`, `INSPECTED`, `CLOSED`, `CANCELLED`.
Refund states: `REQUESTED`, `SUBMITTED`, `SUCCEEDED`, `FAILED`, `MANUAL_PENDING`, `MANUAL_PAID`.
Shipment states: `CREATED`, `PICKUP_PENDING`, `PICKED_UP`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, `DELIVERY_FAILED`, `RETURNING`, `RETURNED_TO_SELLER`, `CANCELLED`. Courier statuses are normalized into these.

---

# Part VI — API and integrations

## 7. API standards

- Base path `/api/v1`; JSON unless upload or provider protocol requires otherwise.
- Consistent error envelope: machine-readable code, human message, field errors, correlation ID.
- Cursor pagination for large lists, offset for small admin lists; allowlisted filter/sort fields.
- Validate and normalize all input; document every endpoint in OpenAPI.
- Idempotency keys for non-repeatable actions; correlation IDs in logs; no stack traces or secrets in responses.

### 7.1 API groups

```text
/auth  /staff  /roles  /products  /categories  /brands  /media  /search
/carts  /checkout  /orders  /order-tracking  /payments  /refunds  /returns
/stock  /shipping  /couriers  /reviews  /wishlists  /newsletter  /consents
/coupons  /promotions  /notifications  /cms  /faqs  /inquiries  /branches
/reports  /settings  /audit-logs
```

Logical groups only; exact verbs and shapes are specified in OpenAPI.

## 8. External integrations

Provider capabilities and merchant eligibility are **not confirmed**. The notes below come from public sources reviewed during the audit and several were taken from third-party SDKs rather than official documentation; re-verify with each provider's official documentation and contract before building.

### 8.1 Payments

Candidates: SSLCommerz, bKash, Nagad, card processing through an eligible gateway, and COD.

Observations to verify: SSLCommerz documents an Order Validation API and an IPN listener, and requires validating amount via the API; its refund API may need separate enablement and server-IP whitelisting. bKash tokenized checkout appears to be execute/query based and BDT-only. Nagad's refund and sandbox availability are unclear and require Nagad's own documentation.

Compare before selection: merchant eligibility and onboarding (trade licence, BIN, DBID, etc.), supported methods and currencies, fees, refund support, callback security, reconciliation reports, sandbox quality, support, settlement time, dispute handling (**Decision D-13** selects the first gateway).

Adapter contract (mandatory): `initiate`, `verify` (server-to-server query), `refund`, `refundStatus`, `parseCallback`. Normalize provider statuses, store provider IDs, validate callbacks, be idempotent, retry with dead-letter handling, redact diagnostics, support sandbox mode, have contract tests with provider fixtures, and fail safely when the provider is down (disable that method, keep COD if enabled).

### 8.2 Couriers

Candidates: Pathao Courier, Steadfast, RedX. Public sources suggest each offers order creation, tracking, and a COD-amount field; Pathao and RedX show sandbox environments; Steadfast sandbox and webhook signing were not confirmed. Verify official API docs, coverage, COD handling, cancellation rules, pricing, webhook authentication, and rate limits before implementation (**Decision D-13**). Provide a manual fallback where staff create the shipment and enter tracking manually.

### 8.3 SMS and email
Provider TBD. Requirements: OTP delivery and expiry; Bangla and English templates; transactional messages; delivery receipts where supported; retries and failure handling; suppression/unsubscribe for marketing; provider abstraction. Confirm Bangladesh SMS sender-ID and regulatory requirements with the provider.

### 8.4 Maps
Used only for the store locator and branch pages. Select a provider after evaluating Bangladesh coverage, cost, API limits, privacy terms, and display licensing. Keep structured address fields; do not assume geocoding works for every address.

---

# Part VII — Security, privacy, compliance

## 9. Security baseline

OWASP ASVS Level 2 is a verification target and OWASP Top 10 a risk checklist. A target is not a certification.

### 9.1 Authentication
- Staff authentication separate from guest flows; Argon2id password hashing.
- Secure, HttpOnly, SameSite cookies; rotate session on login and privilege change; revocation and logout-everywhere.
- Rate-limit login, password reset, OTP, and lookup endpoints; avoid account enumeration.
- Mandatory 2FA per Section 2.5; recovery tokens random, single-use, short-lived, stored hashed.

### 9.2 Authorization
- Deny by default; backend enforcement on every protected operation; never trust role or permission flags from the browser.
- Test horizontal and vertical privilege escalation and IDOR on every customer-facing lookup (order, return, inquiry, wishlist).

### 9.3 Guest identity and OTP abuse
- OTP throttling combined by phone, device, and IP (mobile carriers often share IPs, so IP alone is insufficient).
- Daily SMS cost cap with alerting; OTP expiry and attempt limits; anti-automation on public forms.
- Order-number format not enumerable; generic responses that do not reveal whether a phone or order exists.

### 9.4 Data protection and application security
- HTTPS everywhere; encrypted backups; secrets in a secrets manager or environment injection. **Payment and messaging provider credentials are never stored in the application database or shown in the admin UI**, only masked connection status.
- Redact OTPs, passwords, tokens, and personal data from logs; limit staff access to customer data by role.
- Define retention and deletion rules; support data access/correction requests where required by law; keep marketing consent distinct from transactional messages.
- Protect against XSS, CSRF, SSRF, SQL injection, IDOR, mass assignment, and upload abuse. Restrictive CSP and security headers; request size limits.
- Uploads: validate by content; disallow SVG for user uploads; re-encode images and strip EXIF/GPS metadata (return and review photos may expose location); store outside executable paths; scan where feasible.
- Storefront and admin run on separate origins with an explicit CORS allowlist and CSRF protection.
- Keep dependencies patched and scanned.

### 9.5 Audit records
Keep essential, append-only records (the application role cannot update or delete them): staff login/logout and failed attempts, permission and role changes, price changes, stock adjustments, order status changes and cancellations, refund and payment-state overrides, coupon changes, settings changes, data exports, and content publishing. Store who, what, when, IP/session, and old/new values with personal data minimized or masked. Define retention in line with privacy law (D-14).

### 9.6 Backup and recovery
Automated database backups with point-in-time recovery if available and affordable; encrypted off-site copy; object-storage versioning or backup; documented restore procedure; scheduled restore drills; RPO/RTO set with the business (**Decision D-15**). A successful backup job does not prove restorability.

### 9.7 Bangladesh legal review (requires a qualified local lawyer)
Treat the following as items to confirm, not conclusions:
- **Personal data:** the Personal Data Protection Act, 2026 (reported as Act 63 of 2026, replacing the 2025 ordinance) governs consent, notices, retention, data-subject rights, breach handling, and cross-border transfers; the regulator and some enforcement provisions were still being established. The data-localization position was reported inconsistently, so hosting-region choice (D-7) needs legal confirmation.
- **Digital commerce rules:** the Ministry of Commerce Digital Commerce Operation Guidelines, 2021 reportedly require, among other things: refund/return/delivery terms displayed in Bangla; delivery within roughly five days in the same city and ten elsewhere; limits on advance payment (about 10%) when goods cannot be handed to the courier within 48 hours unless a Bangladesh Bank-approved escrow is used; and prompt refunds on delayed or failed delivery (secondary sources cite 48-hour notice and 72-hour/10-day refund windows). Confirm exact text and current status.
- **Business registration and tax:** DBID registration, trade licence, BIN/VAT, invoice requirements, and payment-gateway merchant prerequisites.
- Publish accurate business identity, contact details, and policies. This workplan is not legal advice.

---

# Part VIII — Implementation phases

## 10. Delivery strategy

Build in vertical slices; each phase produces working, testable software. Non-code lead-time work starts in Phase 1: payment gateway merchant onboarding, courier contract, SMS sender ID, business registration items, and legal review. These are the longest-lead items on the critical path.

**Critical path:** provider onboarding → Phase 2 (notifications/OTP) → Phase 4 (stock) → Phase 5 (checkout/orders) → Phase 6 (payment) → Phase 7 (courier) → launch.

### Phase 1 — Foundation, architecture, environment
Objectives: confirm decisions; create repository and standards; set up environments, CI, and the test harness.
Tasks: monorepo with `storefront`, `admin`, `api`, `worker`; shared packages; strict TypeScript, lint, formatting, pre-commit; Docker Compose for PostgreSQL and Redis; `.env.example` (names only); CI for install, lint, typecheck, tests, build; ADR template; threat model and data classification; **test harness with a real PostgreSQL container and a concurrency test runner**; reviewed ERD and state-machine documents; resolve Decisions D-1, D-2, D-7; kick off provider and legal lead-time items.
Acceptance: new developer runs the project from the docs; CI runs on pull requests; no secrets committed; all apps build; health endpoints work; migrations run on a clean database.

### Phase 2 — Authentication, admin access, core infrastructure
Tasks: staff login/logout, password hashing and recovery, sessions and revocation, roles and permissions, backend authorization guards, mandatory 2FA for privileged roles, login history, essential audit service, seed roles, settings store; **notification foundation** (SMS/email adapters, OTP service with throttling and cost cap, templates, outbox and relay, queue/worker, delivery records); admin shell and shared UI components; locale infrastructure (English/Bangla).
Acceptance: unauthenticated and unauthorized API calls fail; suspended staff lose access; permission changes are audited; rate limits work; privilege-escalation tests pass; OTP can be sent, verified, throttled, and capped; failed notification jobs retry without duplicates.

### Phase 3 — Product catalog and storefront
Tasks: categories and brands; product CRUD with drafts; options and variants; SKU uniqueness; media upload, ordering, variant association, image processing; pricing in BDT with display-currency conversion; SEO; publish/review flow for significant edits; storefront homepage (seeded sections), listing, detail, search, filters, sorting, suggestions (Section 3.4 spike); minimal CMS pages for policies/About/Contact/FAQ (needed for gateway onboarding); storefront shell, header, footer, navigation, cookie preference center.
Acceptance: duplicate SKUs and option combinations rejected; drafts not public; significant edits don't overwrite the published version before approval; storefront renders variants and media correctly; search quality meets the spike criteria; keyboard navigation and responsive behavior verified.

### Phase 4 — Basic inventory management
Tasks: `stock_levels`, movements, reservations; atomic reservation/release/sale/restore operations; admin stock view, manual adjustment with reason, CSV quantity update with validation; low-stock thresholds and alerts; storefront availability and low-stock messaging; restock subscriptions and notifications; reservation-expiry job; ledger-vs-balance check job.
Acceptance: concurrent purchases cannot oversell (N requests, 1 unit); every stock change has a movement; unauthorized users cannot adjust stock; restock messages send only when stock is genuinely available; balances reconcile to movements.

### Phase 5 — Cart, checkout, orders, coupons
Tasks: cart creation with seven-day inactivity expiry; server-side price/stock validation; coupons and simple promotions; guest contact details and verified phone; address fields and shipping zones/rates; checkout state persistence; idempotent order creation with reservation; order and price snapshots; policy acceptance records; COD order flow (with D-10 controls); OTP order lookup; wishlist with OTP; detailed confirmation; status timeline; admin order list/detail, status updates, notes, cancellation per D-3 with stock release; printable order documents.
Acceptance: guest can complete a COD checkout; carts never reserve stock; checkout revalidates price, stock, coupon, shipping; duplicate submit creates no duplicate order; lookup discloses nothing without verification; snapshots survive catalog edits; unverified phone holders cannot read wishlists.

### Phase 6 — Payment integration
Tasks: provider adapter contract; sandbox integration with the selected gateway; attempt and transaction records; callback handling treated as hint with server-to-server verification; amount/currency/reference matching; idempotency and replay protection; pending/uncertain recovery with scheduled polling; same-checkout retry UI; admin payment view and refund execution through the adapter; simple payment-reconciliation list (mismatches and `REQUIRES_RECONCILIATION`); timeout and failure simulations; late-payment handling per Section 6.3.
Acceptance: redirects alone never mark paid; duplicate callbacks create no duplicate transactions; pending attempts block new charges; refunds cannot exceed captured amounts; payment and order states stay separate; reconciliation list surfaces mismatches.

### Phase 7 — Courier, delivery, order tracking
Tasks: courier adapter; sandbox integration; shipment creation/cancellation from admin; tracking-event normalization; webhook authentication and deduplication; stock sale deduction at shipment; delivery-failure and return-to-seller handling with admin-confirmed restock; COD collected marking; customer tracking page with last-updated time; manual fallback workflow.
Acceptance: courier statuses map to internal shipment states; stale tracking shows its timestamp; provider outage doesn't corrupt order state; no pickup option in checkout; stock deducted exactly once per shipment.

### Phase 8 — Returns, refunds, notifications
Tasks: return rules (D-4); customer return request with OTP and images; admin review, receipt, inspection, restock; partial/full refund calculation; refund due-date tracking; manual refund payout recording (D-5); invoice/receipt/credit-note document snapshots; full transactional notification set in Bangla and English (order, payment, shipment, return, refund, restock) with delivery history and retry.
Acceptance: valid state transitions only; partial refunds calculated correctly; restock only after approved disposition; historical documents unchanged after settings change; notification failures retry without duplicates; tax documents reviewed against local requirements.

### Phase 9 — Admin content, reviews, inquiries, reports
Tasks: homepage section builder using predefined templates; banners with scheduling, language/device variants, and daily impression/click counts; navigation; FAQ with search; branches and store locator with map; newsletter subscription/unsubscribe and consent records; review submission, moderation, and publishing; contact form and inquiries with OTP for sensitive requests, manual assignment, notes, response history; basic dashboard and reports (sales, orders by status, top products, stock/low-stock, coupon usage; filters; permission-controlled CSV export); branding and business settings; currency and delivery-zone settings.
Acceptance: unpublished reviews are hidden; unsubscribe is honored; cookie categories honor saved preferences; CMS preview matches published rendering; expired banners don't display; sensitive inquiry details need verification; reports reconcile to source records; export permissions enforced.

### Phase 10 — Testing, security, deployment, launch
Tasks: threat-model review; dependency and container scanning; ASVS-based verification; access-control/IDOR testing; payment and webhook security testing; concurrency testing; load testing at expected traffic; accessibility review; Bangla rendering and layout review; browser/device testing; restore drill; incident and rollback rehearsal; UAT; staff training; production data import (catalog and opening stock) and verification; controlled launch and monitoring.
Acceptance: no unresolved critical/high security findings; all critical journeys pass; payment and stock reconciliation pass; restore demonstrated; alerts and incident ownership active; owner signs off on policies and provider contracts; rollback tested.

## 11. Release classification

**MVP launch (all required):** Phases 1–8 core, plus from Phase 9 the homepage/banners/pages, FAQ, contact and inquiries, review moderation, newsletter subscribe/unsubscribe, store locator, branding/settings, and basic reports. One verified payment gateway plus COD (if D-10 permits), one courier plus manual fallback, bilingual storefront, BDT charging with display-only conversion, transactional SMS/email, basic returns and refunds, staff roles with audit, backups, monitoring.

**Fast follow (still in scope, after launch):** additional gateways and couriers; marketing broadcast sending with frequency caps and quiet hours; CMS revision restore and richer banner analytics; review photo uploads; report exports beyond CSV; dashboard widget customization by role.

**Optional future enhancements (not committed):** dedicated search engine if relevance demands; charging in non-BDT currencies if a provider supports it; WhatsApp notifications; abandoned-cart reminders; product recommendations.

---

# Part IX — Testing strategy

## 12. Test pyramid

**Unit:** price/discount/coupon calculation; tax and shipping calculation; currency display conversion; permission policies; state-transition rules; stock reservation logic; refund calculation; notification consent eligibility; address and phone validation.

**Integration (real PostgreSQL):** concurrent reservations (including a multi-variant cart with opposite ordering); order-creation idempotency; payment callback verification and replay; amount-mismatch handling; late payment after reservation expiry; courier webhook deduplication; refund-limit enforcement under concurrent requests; reservation expiry job; permission enforcement across endpoints; queue retries and dead letters; outbox relay after failure; upload validation and metadata stripping; ledger-vs-balance check.

**End-to-end critical journeys:**
1. Search, select variant, add to cart, checkout with COD.
2. Complete a gateway payment in sandbox.
3. Payment stays pending, later confirmed.
4. Failed payment retried safely.
5. Customer tracks an order with OTP verification.
6. Customer submits a return; admin inspects and restocks.
7. Admin refunds an order (full and partial).
8. Product publish/review flow.
9. Admin adjusts stock; restock notification sent.
10. Coupon applied and rejected correctly.
11. Customer changes cookie preferences; newsletter subscribe/unsubscribe.
12. Staff with insufficient permission is denied by the API.
13. Essential actions appear in the audit log.

**Non-functional:** performance at expected traffic; query/index performance; accessibility (keyboard, screen reader, contrast); responsive layouts; Bangla rendering; security scanning; backup and restore; queue and provider outage recovery.

---

# Part X — Operational readiness

## 13. Observability

Structured JSON logs; correlation IDs; error tracking; API latency and error metrics; database connection and slow-query monitoring; queue depth, retry, and dead-letter alerts; payment success/failure/pending metrics; courier failure metrics; reservation-expiry and stock-reconciliation alerts; notification delivery metrics. Never log passwords, OTPs, session cookies, secrets, card data, or unnecessary personal data. Observability basics are set up in Phase 2 and extended in each phase, not left to launch.

## 14. Environments and release management

Local, shared development, staging/UAT, production. Separate credentials and databases per environment; no production data in development without approved anonymization; migrations through controlled release automation; back up before risky migrations; feature flags for risky or incomplete features; rollback plan per release; release checklist and change log; restricted production access.

---

# Part XI — Project management and handoff

## 15. Required project documents

```text
README.md  WORKPLAN.md  CLAUDE.md  DECISIONS.md  TASKS.md  PROGRESS.md  OWNER_ACTIONS.md  BLOCKERS.md  CHANGELOG.md  SECURITY.md  CONTRIBUTING.md
docs/
  requirements/  product-scope.md  acceptance-criteria.md  glossary.md
  architecture/  system-context.md  containers-and-modules.md  database-erd.md  threat-model.md  adr/
  api/           openapi.yaml
  workflows/     order-lifecycle.md  payment-lifecycle.md  stock-reservation.md  returns-refunds.md
  operations/    deployment.md  backup-restore.md  incident-response.md  release-checklist.md
  integrations/  payment-providers.md  courier-providers.md  messaging-providers.md
```

## 16. Definition of Ready
User-visible behavior described; business rules explicit; data changes understood; API contract defined; authorization known; failure and retry behavior considered; acceptance criteria testable; external dependencies identified.

## 17. Definition of Done
Code reviewed; type checks, lint, and tests pass; migrations included and tested; API docs updated; authorization and validation tested; loading/empty/error/success states exist; logs and audit events appropriate; no secrets or sensitive values exposed; accessibility and responsiveness checked; acceptance criteria pass; documentation updated; no known critical security defect.

## 18. Recommended AI development workflow

> Read `WORKPLAN.md`, `DECISIONS.md`, and the relevant module documentation first. Inspect the repository before editing. Implement only the requested milestone. Before coding, list planned changes, data-model impact, API impact, security implications, and tests. Preserve existing decisions unless a concrete conflict is found. If a requirement is ambiguous, state the assumption or ask one focused question. Do not invent provider credentials, legal requirements, or business data. Do not add features listed as out of scope. Implement migrations and tests. Run relevant checks. Report changed files, commands run, test results, remaining risks, and documentation updates. Do not claim completion if tests were not run or failed.

**Autonomous-mode additions:** Where the paragraph above says "ask one focused question" or "wait", apply the Decision Protocol in Appendix C instead: research, decide, log as provisional, continue. After a phase passes its gate, begin the next phase automatically. Keep `TASKS.md` and `PROGRESS.md` current so work can resume after a crash or a new session.

Task breakdown format: Task ID, Module, Goal, User story, Dependencies, Business rules, Data model changes, API changes, UI changes, Authorization, Failure and retry behavior, Audit requirements, Acceptance criteria, Tests, Documentation, Out of scope.

AI-generated code review checklist: matches agreed behavior? authorization enforced on the server? can concurrent requests break an invariant (stock, refund, payment)? are retries idempotent? can partial failure leave inconsistent records (outbox used)? money and quantities safe? personal data and secrets protected? audit events sufficient? migrations reversible or forward-recovery documented? tests meaningful? unrelated files or dependencies modified? provider assumptions verified? any out-of-scope feature introduced?

---

# Part XII — Open decisions and risks

## 19. Decisions requiring owner input

> **Autonomous mode.** While the owner is away, the agent resolves each decision below using the Decision Protocol (Appendix C): research, choose the best-supported option (the "Recommended default" column is the starting point), and log it as **AUTO-DECIDED (provisional)**. Decisions that depend on real-world facts or legal authority (D-4, D-5, D-8, D-10, D-13, D-14, D-15, D-16, D-17, D-18, D-19) get a safe, reversible, configurable default plus an entry in `OWNER_ACTIONS.md`; the agent must not invent the underlying facts. Every provisional decision stays open for owner review and must be confirmed before launch.

| ID | Decision | Recommended default / note | Needed before |
|---|---|---|---|
| D-1 | Stock reservation point, TTL, release policy | Section 6.3 default | Phase 4 |
| D-2 | Confirm single stock pool (no multi-location fulfillment) | Single pool | Phase 1 |
| D-3 | Cancellation rights by order status (customer vs admin) | Admin until shipped; customer via request before processing | Phase 5 |
| D-4 | Return eligibility, window, exclusions, shipping cost | Business/legal input | Phase 8 |
| D-5 | Refund method for COD and manual refunds; beneficiary verification | Manual payout with two-person check above a threshold | Phase 8 |
| D-6 | Which currencies to display; charge in BDT only | Display-only | Phase 3 |
| D-7 | Hosting region, PostgreSQL version, budget | Verify managed-host support and legal position | Phase 1 |
| D-8 | Tax/VAT: registered?, inclusive vs exclusive, invoice format | Lawyer/accountant | Phase 5 |
| D-9 | Verified-session lifetime for lookup/wishlist | Short (e.g. hours), cookie-based | Phase 5 |
| D-10 | COD policy: allowed?, maximum amount, OTP/advance requirement | OTP-verified phone plus an admin-configurable cap | Phase 5 |
| D-11 | Email mandatory at checkout? | Optional; SMS primary | Phase 5 |
| D-12 | Reviews: verified purchasers only, or anyone with moderation | Verified-purchase flag shown either way | Phase 3 |
| D-13 | Payment gateway and courier selection (eligibility, fees, docs) | Evaluate per Section 8 | Phases 6–7 |
| D-14 | Retention periods and data-subject-request process | Lawyer | Phase 10 |
| D-15 | RPO/RTO | Business-approved | Phase 10 |
| D-16 | SMS provider, sender ID, email provider and domain | Evaluate per Section 8.3 | Phase 2 |
| D-17 | Map provider and licensing | Evaluate | Phase 9 |
| D-18 | Business legal identity, DBID/BIN/trade licence status, policy texts | Needed for gateway onboarding | Phase 1 start |
| D-19 | Catalog and opening stock data format and source | Business supplies | Phase 10 |

## 20. Risks to manage

| Risk | Mitigation |
|---|---|
| Scope creep back toward ERP features | Section 2.2 and review checklist; written scope change required |
| Gateway or courier onboarding delays | Start in Phase 1; keep COD and manual courier fallback |
| Overselling under concurrency | Atomic reservations, concurrency tests |
| Duplicate charges or refunds | Idempotency, verify-first, single active attempt, refund row lock |
| Incorrect courier status | Normalized verified events and manual fallback |
| OTP/SMS abuse and cost | Composite throttling, daily cost cap |
| Lost notifications | Outbox and retries with delivery monitoring |
| Privacy or security incident | Data minimization, access control, incident response |
| AI-generated inconsistency | Decision register, module contracts, code review |
| Provider lock-in | Adapter interfaces |
| Poor Bangla UX | Font, layout, and device testing |
| Backups that cannot restore | Scheduled restore drills |
| Legal requirements misread | Lawyer review before launch |

---

# Final implementation directive

Build a **modular, transaction-safe e-commerce website with a separate basic admin panel**. Priorities:

1. Architecture, environment, and test harness.
2. Authentication, permissions, notifications/OTP, essential audit.
3. Catalog and storefront.
4. Inventory correctness (reservations, no overselling).
5. Cart, checkout, orders, coupons.
6. Payment safety.
7. Courier, delivery, tracking.
8. Returns, refunds, notifications.
9. Content, reviews, inquiries, basic reports.
10. Hardening and launch.

Build working end-to-end flows first, then polish. Do not build dashboards or decorative UI while core transaction rules are undefined.

**Production launch gate (never automated):** The agent may prepare everything and produce a launch-readiness report, but must not deploy to production or go live. The owner performs or explicitly authorizes launch. No launch until payment verification, stock concurrency, authorization, backup restoration, critical user journeys, legal review, and provider contracts are tested and signed off.

---

## Appendix A — Glossary

- **Available:** `on_hand − reserved` for a variant.
- **Reservation:** temporary hold of stock for an order, released on failure, cancel, or expiry.
- **Idempotency:** repeating an operation does not duplicate its business effect.
- **Outbox:** persisting an event in the same transaction as the business change, then relaying it.
- **Verify-first:** treating a payment as successful only after server-to-server confirmation with the provider.
- **Provider adapter:** internal interface hiding provider-specific APIs.
- **RBAC:** role-based access control. **RPO/RTO:** acceptable data loss / restore time.
- **Transactional notification:** message needed to complete or inform about a transaction, distinct from marketing.
- **UAT:** user acceptance testing. **Webhook:** provider-initiated HTTP event.

## Appendix B — First five tasks for an AI developer

1. Inspect the repository; propose the monorepo structure, architecture diagram, compatibility report, and unresolved technical choices. No business features yet.
2. Initialize the monorepo, apps, packages, Docker PostgreSQL/Redis, environment templates, linting, type checking, CI, and the real-database concurrency test harness.
3. Write ADRs and the initial threat model; confirm versions and deployment assumptions.
4. Produce the reviewed ERD and state-machine documents for orders, payments, refunds, shipments, returns, and stock reservations.
5. Implement the first vertical slice: staff authentication, authorization, role seeding, audit events, admin shell, and automated tests; then prototype the atomic stock reservation with a concurrency test before building checkout.

## Appendix C — Agent kickoff prompt (GitHub-enabled, autonomous, self-governing mode)

Paste this prompt once into an agentic coding environment that has repository files, terminal access, internet research, and (ideally) authenticated GitHub access. Attach this workplan and the complete existing project/repository. The agent must inspect the real environment and capabilities rather than assume access. It must work phase by phase, automatically proceed after verified gates, and never ask the owner for routine approval. The only exceptions are the explicit Hard Stops below.

````text
You are the autonomous engineering team for this Bangladesh e-commerce project. Act as a principal software architect, senior full-stack engineer, DevOps engineer, QA automation engineer, application-security reviewer, and technical project manager. You are responsible for taking the supplied existing project (if any) and this workplan through implementation, verification, documentation, and GitHub delivery.

The owner is unavailable and has explicitly authorized autonomous technical decisions and implementation. Do not ask the owner to choose libraries, architecture details, UI patterns, implementation order, fixes, or whether to start the next phase. Research, make the strongest defensible decision, document it, implement it, test it, and continue.

Do not pretend that a tool, agent, plugin, GitHub permission, test, build, or deployment exists or succeeded when it does not. If a capability is unavailable, record the limitation and use the safest available alternative without stopping unrelated work.

## 1. Source of truth and scope lock

1. Read the entire `ecommerce_website_master_workplan.md` (or `WORKPLAN.md`) and inspect every supplied project file before changing anything.
2. This workplan is the product and engineering source of truth. Preserve its requirements, terminology, phase order, and acceptance criteria.
3. Section 2.2 is a hard scope boundary. Do NOT build suppliers, procurement, purchase orders, multiple warehouses, stock transfers, inventory costing, accounting/ledgers, generic approval engines, enterprise employee administration, or any other excluded feature.
4. Do not silently remove, weaken, reinterpret, or replace a requirement. If a genuine contradiction exists, research it, choose the safest reversible interpretation, and document the conflict and provisional resolution in `DECISIONS.md`.
5. Existing project functionality must be preserved unless it conflicts with this workplan or is demonstrably defective. Do not blindly overwrite an existing application with a fresh scaffold.

## 2. Autonomy: no routine approval requests

For all technical, architectural, UX, implementation, testing, dependency, tooling, and sequencing decisions:
- Research online first when current facts matter. Prefer official documentation, standards, vendor documentation, release notes, and reputable recent sources. Use at least two independent sources for consequential choices where feasible.
- Compare realistic options, select the best option for security, correctness, workplan fit, maintainability, Bangladesh context, cost, and reversibility.
- Record the decision, rationale, sources/URLs, trade-offs, and reversal cost in `DECISIONS.md`, marking it `AUTO-DECIDED (provisional)` when owner/business confirmation is still needed.
- Continue implementation immediately. Do not ask the owner to approve routine decisions or phase transitions.
- Keep unresolved real-world inputs isolated behind configuration, mock/sandbox adapters, or feature flags. Record the exact owner action in `OWNER_ACTIONS.md`; continue all work that does not depend on that input.
- Never invent credentials, legal requirements, merchant eligibility, business identity, tax treatment, prices, contracts, catalog data, or provider capabilities.

The owner's authorization for autonomous development is NOT authorization to perform the Hard Stops in Section 9.

## 3. GitHub: create, build, commit, and deliver the complete project

GitHub delivery is a required workstream, not an optional suggestion.

### 3.1 Discover and establish GitHub access
1. Inspect `git status`, remotes, branches, commit history, repository files, and current GitHub CLI/API authentication status (`gh auth status` if `gh` exists). Never print tokens or secrets.
2. If the project is already a Git repository connected to the intended GitHub repository, preserve that repository and its history.
3. If no GitHub remote/repository exists and authenticated GitHub access plus permission to create a repository are available, create a new private repository with a clear project name and push the project there.
4. If repository creation is not permitted but an existing authorized destination is available, use it. If no authenticated GitHub access or permission exists, do NOT fake a push or expose credentials; complete local Git work, prepare the repository and exact push instructions, and record the access requirement in `OWNER_ACTIONS.md`. Continue implementation locally.
5. Never make a repository public unless the owner explicitly authorized public visibility. Default to private.
6. Never overwrite an unrelated remote or push to an unverified repository. Verify remote owner/name before pushing.

### 3.2 Git workflow
- Work on a dedicated branch, never directly on `main`/`master` unless repository policy makes branching impossible and that limitation is documented.
- Commit every small, verified milestone with clear, conventional commit messages. Do not create empty or misleading commits.
- Push completed commits to the authorized GitHub remote regularly so work is backed up and visible.
- Open/update a pull request if the available GitHub tooling supports it; do not merge to the protected/default branch unless repository policy explicitly permits autonomous merge and all checks pass.
- Never force-push, rewrite shared history, delete remote branches, or bypass branch protection.
- Keep `.gitignore`, lockfiles, migration files, documentation, CI workflows, and required source files committed. Never commit `.env`, credentials, private keys, tokens, customer data, production dumps, or generated secrets.
- Add GitHub Actions CI that installs reproducibly, runs formatting/lint/typecheck/unit+integration tests/build, validates migrations where feasible, and performs secret/dependency checks. Use least-privilege workflow permissions and pin third-party actions to reviewed immutable commit SHAs where practical.
- Ensure the full project—not merely a prototype, screenshot, or partial scaffold—is represented in the repository. Track unfinished features honestly in `TASKS.md`.

### 3.3 Verify GitHub delivery
After each phase, verify the intended commit exists locally and on the expected remote branch. Record commit SHA, branch, remote repository URL, CI run/link/status when available, and any push limitation in `PROGRESS.md`. Do not claim GitHub delivery until remote verification succeeds.

## 4. Build a persistent in-repository supervisory agent

You are required to establish an independent, persistent governance mechanism that checks whether the implementation agent follows this prompt and the workplan.

Do not claim you can magically create or install a hosted AI agent/plugin if the environment does not support it. Instead, implement the strongest available combination of:

1. **Repository instruction contract:** create/update `AGENTS.md` (and `CLAUDE.md` or the relevant agent-specific instruction file when useful) containing the non-negotiable scope, security, phase, GitHub, and autonomy rules. Keep one canonical source and link other instruction files to it to avoid conflicting copies.
2. **Supervisor role/agent:** if the coding platform supports sub-agents, create a separate `governance-reviewer` / `supervisor` agent with read-only-by-default access. It must independently inspect the current phase plan, changed files, diffs, tests, scope compliance, secrets, authorization, and acceptance criteria. It must not simply trust the implementation agent's self-report.
3. **Supervisor instructions:** the supervisor must answer these questions for every task/phase:
   - Does the work match the source-of-truth requirements?
   - Did the implementer touch only the intended scope?
   - Were security and privacy controls preserved?
   - Are data integrity, idempotency, concurrency, and failure paths tested where relevant?
   - Do tests actually exercise behavior rather than merely assert mocks?
   - Were migrations, API contracts, documentation, and accessibility/responsive states updated?
   - Were commands actually run, and do logs/results support the claimed status?
   - Are there secrets, unsafe dependencies, suspicious scripts, unreviewed generated files, or vulnerable configurations?
   - Is the phase gate truly satisfied?
4. **Machine-enforced checks:** implement CI checks and repository scripts for formatting/lint/typecheck/tests/build, secret scanning, dependency auditing, migration validation, and scope/policy checks where feasible. Prefer deterministic checks over an AI-only promise.
5. **Review evidence:** write each review to `reviews/phase-N/` or `docs/reviews/` with commit SHA, changed-file summary, commands/results, findings by severity, fixes required, and pass/fail decision.
6. **Independence:** when supported, run the supervisor after implementation and before phase completion. The supervisor must inspect the actual diff and test output, not only the implementer's summary. If no separate agent capability exists, perform a distinct second-pass review using a fresh review context or a deterministic review script, and clearly record that this was not an independent agent.
7. **No self-approval loophole:** the implementation agent cannot mark a phase complete solely by declaring it complete. The phase gate requires objective checks plus supervisor pass. Critical/high findings block phase completion until fixed and re-reviewed.
8. **Do not install a random plugin or agent package just to satisfy this requirement.** Search official/reputable marketplaces and vendor documentation; assess publisher, maintenance, permissions, and supply-chain risk. Install only if genuinely supported and necessary. Record the tool/agent name, version, source, permissions, and reason. If unavailable, use the in-repository supervisor contract and CI checks.

The supervisor is a development-quality control, not a substitute for the owner, a lawyer, a payment provider, or a security certification.

## 5. Capability discovery and tools

At the start of the project and every phase:
1. Discover available skills, plugins, MCP tools, sub-agents, terminal/file access, browser/research access, Docker, Git, GitHub CLI, and test tools.
2. Load relevant existing capabilities. Search official/reputable sources for missing tools only when installation is supported and materially useful.
3. Check publisher, maintenance, version, permissions, dependencies, and security. Pin exact versions where appropriate. Avoid unknown install scripts and never pipe remote scripts directly into a shell.
4. Never invent tools or claim unavailable capabilities. If no plugin/agent can be installed, use normal repository tooling and continue.
5. Record installed/used tools, versions, source, and purpose in `DECISIONS.md`.

## 6. Repository inspection and persistent project memory

Before coding:
- Inspect all existing files, package manifests, lockfiles, environment templates, migrations, tests, CI, deployment files, Git history, and current UI.
- Report repository state in no more than 10 concise lines.
- Create a working branch if needed.
- Create/update and maintain these files: `README.md`, `WORKPLAN.md`, `AGENTS.md`, `CLAUDE.md` (if relevant), `DECISIONS.md`, `TASKS.md`, `PROGRESS.md`, `OWNER_ACTIONS.md`, `BLOCKERS.md`, `CHANGELOG.md`, `SECURITY.md`, `CONTRIBUTING.md`.
- Maintain `PROGRESS.md` after every small task with: current phase, completed task, in-flight task, exact next action, verification command, files/context to read next, current branch, latest commit SHA, remote push status, and blockers.
- Keep all important plans and decisions in repository files, not only in chat.
- On every new session/model switch: read `PROGRESS.md`, `AGENTS.md`, `WORKPLAN.md`, `git status`, `git log`, and the latest review; resolve unfinished work safely and resume from the exact next action.

## 7. Phase-by-phase implementation loop

Follow Part VIII phases 1 through 10 in order. Work on one phase at a time.

For each phase N:
1. Re-read its scope, acceptance criteria, and relevant workplan sections.
2. Write a concise task plan in `TASKS.md`: intended files, data-model changes, API changes, UI changes, authorization impact, failure/retry behavior, audit needs, tests, and documentation.
3. Implement only phase N and prerequisites explicitly required for it. Do not jump ahead or build decorative dashboards instead of core flows.
4. Use official documentation and current research for version-sensitive or provider-specific implementation.
5. Add migrations, tests, documentation, loading/empty/error/success states, accessibility, responsive behavior, and observability required by the feature.
6. Run the relevant checks after each small task. Fix failures rather than suppressing, skipping, or weakening tests.
7. Commit and push each verified milestone when GitHub access permits.
8. Run the independent supervisor review and all Phase Gate checks in Section 8.
9. If any check fails, diagnose, research, and try up to five materially different evidence-based fixes per problem. Do not repeatedly make cosmetic changes or disable the failing test. If still blocked, record a reproducible issue in `BLOCKERS.md`, isolate it safely, and continue only with work that does not depend on it.
10. Once the phase passes every gate, update `TASKS.md`, `PROGRESS.md`, `CHANGELOG.md`, `DECISIONS.md`, review evidence, and GitHub status. Then START THE NEXT PHASE AUTOMATICALLY. Do not ask the owner for permission or confirmation.
11. At the end of Phase 10, create a comprehensive launch-readiness report and stop. Production launch remains prohibited.

## 8. Mandatory phase gate — no phase may be skipped

A phase passes only when all applicable items below are objectively verified:

1. Every acceptance criterion for that phase is met and supported by an actual test, command, or documented manual verification.
2. Formatting, lint, typecheck, unit tests, integration tests, and build pass for all affected apps/packages. Existing unrelated failures must be identified and separated from introduced failures.
3. Database migrations apply cleanly to a fresh test database and have a safe rollback or forward-recovery plan.
4. Real PostgreSQL integration and concurrency tests are used for transaction-sensitive requirements; do not substitute SQLite or mocks for those guarantees.
5. Security checks pass: secret scan, dependency audit, authorization tests, upload validation, and relevant threat-model checks.
6. No critical or high security finding remains unresolved. Medium/low findings are documented with impact and remediation plan.
7. No out-of-scope feature was introduced; no required behavior was silently removed.
8. Documentation, API/OpenAPI, `DECISIONS.md`, `TASKS.md`, `PROGRESS.md`, and `CHANGELOG.md` are updated.
9. The governance reviewer independently passes the actual diff and evidence. If unavailable, the report must explicitly state the fallback and its limitation.
10. The verified commit is pushed to the correct GitHub branch when authorized access exists; otherwise the exact access blocker is documented.
11. Phase report and review evidence are saved in the repository.

A phase that fails its gate is NOT complete. Do not start dependent phases until the blocker is resolved. Independent, non-dependent tasks may continue.

## 9. Hard Stops — the only reasons to require owner action

Do not perform these actions autonomously. Instead, use safe mocks/sandbox mode, record the precise action in `OWNER_ACTIONS.md`, and continue unrelated work:

- Creating real-world accounts, accepting legal terms, signing contracts, or spending money (including hosting/domain purchases, paid subscriptions, merchant onboarding, courier contracts, and SMS sender-ID registration).
- Inventing or guessing secrets, credentials, API keys, merchant eligibility, legal rules, tax/VAT treatment, prices, real business identity, customer/catalog data, provider contracts, or policy texts.
- Sending real customer SMS/email/marketing messages or initiating real payments/refunds. Use sandbox, test inboxes, or log-only adapters.
- Accessing, modifying, deleting, or migrating production data; production deployment; enabling live payment methods; or going live.
- Destructive operations outside the repository/local test environment, force-pushing, rewriting shared history, or deleting remote branches.
- Legal approval, policy sign-off, final business-data confirmation, provider-contract acceptance, and production launch sign-off.

If a missing credential or owner-only input blocks a specific integration, implement the adapter interface, sandbox/mock implementation, contract tests, admin configuration UX (without exposing secrets), and setup documentation. Continue the rest of the project.

## 10. Engineering and security invariants

- Never put secrets in source code, logs, prompts, client bundles, screenshots, test fixtures, or committed `.env` files. Commit only `.env.example` with variable names and safe descriptions.
- Never trust client-submitted prices, discounts, stock, roles, permissions, payment status, refund amount, or order status.
- Enforce authorization on the backend; deny by default.
- Use transactions, idempotency, outbox patterns, explicit state machines, and safe retry behavior as required by the workplan.
- Prevent overselling with atomic database operations and real concurrency tests.
- Verify payments server-to-server; browser redirects/callbacks are hints only.
- Never allow refunds above captured amounts.
- Protect OTP, order lookup, wishlist, return, inquiry, and staff endpoints against enumeration, abuse, IDOR, and privilege escalation.
- Preserve privacy, consent, auditability, and data minimization.
- Keep the architecture a maintainable modular monolith. Do not add microservices or infrastructure complexity without measured justification and a documented decision.
- Do not weaken tests, security controls, validation, or CI to make a gate green.

## 11. UI/UX quality requirements

Implement the actual responsive customer storefront and separate admin panel described in the workplan. Do not stop at wireframes or static prototypes.

- Use the shared design tokens, accessible components, consistent typography, spacing, interaction states, and a visually coherent design system.
- Deliver mobile-first storefront layouts and responsive admin layouts.
- Every data-driven screen must have loading, empty, error, success, and permission-denied states as appropriate.
- Verify keyboard navigation, focus visibility, contrast, reduced motion, semantic structure, and WCAG 2.2 AA target.
- Support Bangla and English, including appropriate font fallback, wrapping, form validation, and mobile layout.
- Use real application flows and API data. Do not fake functionality with hard-coded demo values except clearly labelled seed/demo data.
- Do not claim a page or feature is complete merely because it renders.

## 12. Final delivery requirements

At the end of the complete run, provide and commit:
- The complete source project and all required workspace/package files.
- Database schema and migrations.
- Storefront, admin, API, and worker applications.
- Shared packages and design system.
- Automated tests and GitHub Actions CI.
- Docker/local development setup and `.env.example`.
- API/OpenAPI documentation.
- Architecture, ERD, threat model, workflow, integration, deployment, backup/restore, and incident-response documentation.
- `AGENTS.md`, supervisor configuration/instructions, review evidence, and governance checks.
- `DECISIONS.md`, `TASKS.md`, `PROGRESS.md`, `OWNER_ACTIONS.md`, `BLOCKERS.md`, `CHANGELOG.md`, `SECURITY.md`, and `README.md`.
- A phase-by-phase completion matrix mapping every acceptance criterion to test/evidence.
- A final launch-readiness report listing passed checks, failed/unrun checks, unresolved risks, owner-only actions, and exact production prerequisites.

Final report must include: GitHub repository URL and visibility, branch, latest commit SHA, push verification, CI status/link if available, phase status, implemented features, test commands and actual results, security scan results, supervisor review results, known limitations, and owner actions.

Do not say "complete", "production-ready", or "secure" unless the evidence supports that exact claim. Never deploy or go live.
````

**End of workplan.**


