# PROGRESS

**Updated:** 2026-12-05
**Current phase:** Phase 4 — inventory, slice 2 done (Phase 3 gate passed 2026-12-05; P3-15 now closed)
**Branch:** `freebuff/ad6722a2a2d49ef56b979b97`

## Phase 1 — DONE

Monorepo (storefront, admin, API, worker, three shared packages), strict TypeScript,
ESLint/Prettier, Prisma 7 baseline migration, Docker Compose for PostgreSQL 17 and
Redis 7, SHA-pinned CI, governance and architecture documents. Reviewed under
`reviews/phase-1/`.

## Phase 2, slice 1 — DONE (P2-00, P2-01, P2-02, P2-04)

Identity schema and migration (`employees`, `roles`, `permissions`,
`role_permissions`, `sessions`, `password_reset_tokens`, `two_factor_methods`,
`login_attempts`), permission catalogue plus the six system roles seeded
idempotently, Argon2id hashing, opaque revocable sessions, lockout with a fresh
allowance after expiry, login history, and global deny-by-default
`AuthGuard` + `PermissionsGuard`. Reviewed under `reviews/phase-2/slice-1-identity-review.md`.

## Phase 2, slice 2 — DONE (P2-05, P2-12)

- **Two-factor authentication.** `otpauth` TOTP (SHA-1 / 6 digits / 30 s, ±1 step).
  A correct password issues a purpose-bound, single-use challenge instead of a
  session; the session only exists after `/auth/2fa/login` (TOTP or recovery code)
  or `/auth/2fa/enrol/confirm`. Challenge digests live in `two_factor_challenges`,
  expire in 5 (login) or 10 (enrolment) minutes and burn after 5 wrong codes.
- **Secret handling.** The TOTP secret is stored AES-256-GCM encrypted under
  `APP_ENCRYPTION_KEY` (32 bytes, base64). Without that key the 2FA endpoints
  answer 503 rather than inventing a default.
- **Replay protection.** Accepted TOTP steps are recorded in
  `two_factor_methods.last_used_step` and rejected with `afterCounter`.
- **Recovery codes.** Ten 80-bit, ambiguity-free codes, returned once, stored only
  as SHA-256 digests, single use, accepted with or without separators and in any
  case. Disabling 2FA requires the password and a valid code, is refused for roles
  that require 2FA, and revokes every session.
- **Error envelope.** `AllExceptionsFilter` registered as `APP_FILTER`: every
  response now carries `code`, `message`, `correlationId` and optional
  `fieldErrors`; unhandled errors are generic to the client and logged with the
  same correlation ID. This closes slice-1 finding L1.
- Decision records ADR-012 (2FA mechanism) and ADR-013 (error envelope); ERD,
  OpenAPI, `.env.example` and the CI migration checks updated.

## Verification actually run

| Command                                            | Result                                                                                                                                                                  |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run format:check`                             | pass                                                                                                                                                                    |
| `npm run lint`                                     | pass, 0 warnings                                                                                                                                                        |
| `npm run typecheck`                                | pass, all workspaces (Prisma client regenerated first)                                                                                                                  |
| `npm test`                                         | pass, 134 tests (API 121, worker 1, validation 12)                                                                                                                      |
| `npm run build`                                    | pass, API + worker tsc, storefront and admin Next builds                                                                                                                |
| `prisma validate`                                  | pass                                                                                                                                                                    |
| `prisma migrate diff` vs `0001`–`0003` DDL         | identical apart from handwritten `CHECK` constraints, extensions and the split `ADD COLUMN`                                                                             |
| `scripts/secret-scan.sh`, `scripts/scope-check.sh` | pass                                                                                                                                                                    |
| Live API without a database                        | health 200; `/auth/me` 401 with `correlationId`; login and both 2FA endpoints 400 with field errors; `/auth/2fa/disable` 401; unhandled error 500 as a generic envelope |
| RFC 6238 TOTP vectors                              | pass (T=59 and T=1111111109), plus skew, stale-code and replay cases                                                                                                    |

Not verified locally: applying migrations and running the seed against a real
PostgreSQL, and therefore every flow that touches the database end to end —
there is no PostgreSQL, Docker or root access in this VM (B-2). CI applies the
migrations, seeds, and asserts the identity and 2FA tables exist.

## Phase 2 gate — PASSED 2026-12-04

`reviews/phase-2/gate-review.md` records the real command output
(`reviews/phase-2/verify-20261204T034142Z.log`): format, lint, typecheck, 157 tests,
build, secret scan and scope check all pass, and the migration DDL agrees with
`0001`–`0006`. H1 is closed; H2 is closed as an owner-configured mail provider
(ADR-019) and carried as a launch blocker; H3–H7 stay on the Phase 10 backlog.
Verification ceiling is T1 — no PostgreSQL or Redis exists in this VM (B-2).

## Phase 3, slice 1 — DONE (P3-01 … P3-09)

- **Schema.** `0007_catalog` adds 16 tables: categories/translations, brands/translations,
  products/translations, product↔category links, options and option values with their
  translations, variants, variant↔option-value links, media, media↔variant links and
  publish revisions. Handwritten constraints: non-negative prices, compare-at ≥ price,
  positive weight, no self-parenting category, exactly one primary category per product
  (partial unique index) and a trigram index per translated name.
- **Domain rules** (`catalog.domain.ts`, 21 tests): Unicode-aware `slugify` that keeps
  Bangla letters and vowel signs, collision-free slugs, the publishing state machine,
  publish blockers, option-key validation and the category tree with orphan promotion.
- **Admin API** (`/admin/catalog/**`): category/brand/product CRUD, option and variant
  replacement, media attach/remove, status transitions, cycle and in-use refusals, and an
  audit record for every mutation. Publishing writes a `product_revisions` snapshot.
- **Public API** (`/catalog/**`): published-only category tree, category with breadcrumb,
  brands, cursor-paginated product list with category/brand/text/price filters, and product
  detail by locale slug. Contracts and Zod schemas are shared with the apps.
- **Storefront**: `/[locale]` routes (home, category, product, search) with English and
  Bangla copy, real BDT formatting, breadcrumbs, empty and error states. `force-dynamic`
  so a build-time outage is never cached as content.
- **Admin**: `/catalog` list with review/publish/unpublish actions and category publishing;
  `/catalog/new` and `/catalog/[id]` product editor for the code, brand, categories, both
  language fields, SEO fields, options with translated values and variants with option
  selection. Taka input is converted to poisha by `buildProductPayload` in `@bd/validation`
  (11 tests), which also returns every validation problem at once.
- **Demo catalog (P3-09)**: `SEED_DEMO_CATALOG=yes npm run prisma:seed:demo -w @bd/api`
  writes three categories, one brand and three products labelled `(demo)`, published with a
  revision snapshot, and skips any product code that already exists. The guard refuses
  without the flag, without `DATABASE_URL`, and always with `NODE_ENV=production`; the
  refusal paths were executed. The data is validated against `productCreateSchema` in tests.

Checks actually run: `format:check` pass, `lint` pass (0 warnings), `typecheck` pass across
all seven workspaces, `test` pass (178 API + 6 worker + 23 validation = 207 tests; 29
catalog domain/mapper, 10 demo-seed, 11 product-form mapping), `build` pass (API, worker,
storefront and admin), `prisma validate` pass, and the schema diffs to 30 tables, 55 indexes
and 11 enums (14 + 16 tables from `0001`–`0007`). `secret-scan` and `scope-check` pass.

Not verified: no database, Redis or object storage in this VM, so no catalog query has
run against real PostgreSQL and both apps were only built, not exercised against a live
API (B-2).

## Phase 3 gate — PASS (2026-12-05, `LIMITED-INDEPENDENCE`)

`scripts/verify-phase.sh 3` passed all seven checks on a clean `npm ci`
(`reviews/phase-3/verify-20261205T022632Z.log`): format, lint, typecheck, 207 tests
(178 API / 6 worker / 23 validation), build of all four apps, secret scan and scope
check. `prisma validate` passes and the schema diff still produces exactly the 30 tables,
33 index statements and 11 enums the migrations create. Review:
`reviews/phase-3/gate-review.md`.

The gate is honest about what it does not cover. Five items are carried, not done:
P3-15 significant-edit approval (the one required behaviour still missing — editing a
published product currently goes live without review), P3-13 sitemap/robots/JSON-LD,
P3-14 `SearchService` and a measured search spike (needs a database), P3-10 OpenAPI for the
three Phase 2 routes, P3-11 media upload (needs bucket credentials). Keyboard/responsive and
mobile Core Web Vitals are unverifiable without a browser. ADR-021 records why the phase is
closed for sequencing with those carried.

## Phase 4, slice 1 — DONE (P4-01 … P4-04, P4-09)

- **Schema.** `0008_inventory` adds `stock_levels` (one pool per variant),
  `stock_movements` (append-only ledger) and `stock_reservations` (claims with a
  status and an expiry). CHECKs enforce `on_hand >= 0`, `reserved >= 0`,
  `reserved <= on_hand`, a non-zero movement delta that agrees with its
  before/after values, and a positive reservation quantity. A partial unique
  index keeps one `ACTIVE` reservation per order item; a trigger refuses
  `UPDATE`/`DELETE` on movements. Not applied locally (B-2).
- **Atomicity.** Every balance change is one conditional `UPDATE` whose `WHERE`
  carries the invariant, and zero affected rows becomes a 409. `InventoryService`
  exposes `reserve`, `resolveReservation`, `consumeReservation`, `releaseExpired`
  and `reconcile` so Phase 5's checkout reuses one implementation. 27 domain
  tests cover reservation, release, consumption, adjustment, the CSV parser and
  the reconciliation rule.
- **Admin API.** `GET /admin/inventory/stock` (search, low-stock filter, cursor),
  `GET /stock/:variantId` (zeros for a never-stocked variant), `POST /adjust`
  (signed delta, mandatory reason, before/after audit), `PATCH /threshold`,
  `POST /stock/bulk` (CSV with per-line failures, applied row by row),
  `GET /movements` and `POST /reservations/:id/release`.
- **Docs.** Inventory paths and the `StockLevel`/`StockMovement` schemas in
  `docs/api/openapi.yaml`; Phase 4 tables and invariants in
  `docs/architecture/database-erd.md`; ADR-022 records the conditional-`UPDATE`
  model and why reservations are a separate ledger from movements.

Still open in Phase 4: restock subscriptions and low-stock alerts (P4-05), the
worker schedule for expiry and reconciliation (P4-06), inventory-aware variant
reconciliation on product edits (P4-07), and the admin stock screens (P4-08).

## P3-15 — significant-edit approvals — DONE (2026-12-05)

- **Schema.** `0009_product_change_requests` adds `product_change_requests` with the
  validated payload, the changed field names, the requester and the review outcome. A
  partial unique index allows one `PENDING` request per product.
- **Rule.** Editing a `PUBLISHED` product queues the update instead of applying it; drafts,
  in-review and archived products still update in place. Every field in
  `productUpdateSchema` counts as significant (`product-approval.domain.ts`, 11 tests).
- **Service and endpoints.** `PUT`-style `PATCH /admin/catalog/products/:id` now returns
  `ProductUpdateResult` (`applied` + `changeRequestId`). `GET
/admin/catalog/change-requests` lists the queue; `POST .../:id/approve` re-validates the
  payload, applies it and writes a revision in one transaction; `POST .../:id/reject`
  requires a reason. Both are `catalog.publish`.
- **Admin UI.** `/catalog/change-requests` with status filters, approve/reject with a
  required rejection note, and a nav entry visible only to publishers. The product editor
  reports `applied: false` instead of leaving the page as if it had saved.
- **ADR-023** records why a payload queue was chosen over parallel draft tables or revert-only.

## Phase 4, slice 2 — DONE (P4-05, P4-06, P4-07)

- **Restock subscriptions.** `0010_restock_subscriptions` plus
  `POST /catalog/variants/:variantId/restock-subscriptions` (public, email + locale only,
  idempotent, `ALREADY_IN_STOCK` when it is buyable now) and a staff list at
  `GET /admin/inventory/restock-subscriptions`.
- **Alerts.** `InventoryAlertsService` runs after a committed stock change: a crossing into
  low/out-of-stock writes a SYSTEM audit event (`inventory.stock.low`), and a variant that
  becomes sellable again queues one `restock_available` email per active subscriber and
  marks them `NOTIFIED`.
- **Worker schedule.** `InventoryScheduler` expires reservations every 60 s and reconciles
  `on_hand` against the movement ledger every 6 h, using the worker's own `pg` pool, with
  one pass of each kind at a time; no Redis required (ADR-024).
- **Variant reconciliation (P4-07).** Editing a product now matches variants by SKU instead
  of deleting and recreating them, so the stock level, movement history and reservations
  survive a price or option edit. Removing a variant that still holds stock is refused with
  `VARIANT_IN_STOCK`; a SKU owned by another product is refused with `SKU_TAKEN`.

Checks actually run for this slice: `prisma validate` pass; schema diff vs `0001`–`0010`
35 tables / 15 enums / 64 index statements; `typecheck` pass across all workspaces; `test`
pass (229 API + 11 worker + 31 validation = 271 tests); `lint`, `format:check`, `build`,
`secret-scan` and `scope-check` pass. Nothing that touches PostgreSQL was executed locally
(B-2): no migration was applied, so the change-request transaction, the worker SQL and the
restock notification path are verified by unit tests and review only (T1).

## Exact next action

1. P4-08: admin stock screens (list with low-stock filter, adjust with reason, movement
   history, CSV import) against the existing `/admin/inventory/**` API.
2. Then the Phase 4 gate: `scripts/verify-phase.sh 4` and `reviews/phase-4/gate-review.md`.
