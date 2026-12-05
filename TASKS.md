# TASKS

Status: `DONE` · `IN PROGRESS` · `TODO` · `BLOCKED`

## Phase 1 — Foundation, architecture, environment — DONE

| ID    | Task                                                                                            | Status                     | Evidence                                                                                         |
| ----- | ----------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------ |
| P1-01 | Inspect repository state                                                                        | DONE                       | Empty tree except an unrelated `000.srt`; one commit, branch `freebuff/ad6722a2a2d49ef56b979b97` |
| P1-02 | Monorepo: `apps/{storefront,admin,api,worker}`, `packages/{contracts,validation,design-tokens}` | DONE                       | `npm run build`                                                                                  |
| P1-03 | Strict TypeScript, ESLint flat config, Prettier                                                 | DONE                       | `npm run typecheck`, `npm run lint`, `npm run format:check`                                      |
| P1-04 | Docker Compose for PostgreSQL 17 + Redis 7                                                      | DONE (config)              | `infrastructure/docker/docker-compose.yml`; Docker unavailable in the agent VM (B-2)             |
| P1-05 | `.env.example` with names only                                                                  | DONE                       | `.env.example`                                                                                   |
| P1-06 | CI: install, format, lint, typecheck, test, build, migrations, secret scan, scope check         | DONE (config)              | `.github/workflows/ci.yml`; actions pinned to SHAs                                               |
| P1-07 | Health endpoint on the API                                                                      | DONE                       | Live `GET /api/v1/health` returned 200 with correlation ID                                       |
| P1-08 | Worker process skeleton with graceful shutdown                                                  | DONE                       | `apps/worker`, unit test                                                                         |
| P1-09 | Prisma 7 baseline migration and config                                                          | DONE (local apply pending) | `prisma validate` passes; apply verified in CI job (B-2)                                         |
| P1-10 | ADRs, threat model, ERD and state-machine documents                                             | DONE                       | `DECISIONS.md`, `docs/`                                                                          |
| P1-11 | Governance files and supervisor contract                                                        | DONE                       | `AGENTS.md`, `PROGRESS.md`, `OWNER_ACTIONS.md`, `BLOCKERS.md`                                    |
| P1-12 | Provider-onboarding and legal-review packs                                                      | DONE                       | `OWNER_ACTIONS.md`                                                                               |

## Phase 2 — Authentication, admin access, core infrastructure — DONE (gate passed 2026-12-04)

### Slice 1 — Identity schema, staff sign-in, sessions, permission guards — DONE

| ID    | Task                                                    | Status | Evidence                                                                                                   |
| ----- | ------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| P2-01 | `employees`/`roles`/`permissions` schema + migration    | DONE   | `prisma/migrations/0002_identity`, `prisma/schema.prisma`; SQL equal to `prisma migrate diff` output (B-2) |
| P2-02 | Staff login/logout, sessions, revocation, login history | DONE   | `identity/auth/auth.service.ts`, `identity/session/session.service.ts`; service tests                      |
| P2-04 | RBAC guards and permission policy service               | DONE   | `identity/rbac/*` plus guard and policy tests; guards registered as `APP_GUARD`, deny by default           |
| P2-00 | Permission catalogue and system-role seed               | DONE   | `packages/contracts/src/identity.ts`, `apps/api/prisma/seed.ts`; seed step in the CI migrations job        |

### Slice 2 — Two-factor authentication and the error envelope — DONE

| ID    | Task                                                           | Status | Evidence                                                                                                                                           |
| ----- | -------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| P2-05 | Mandatory 2FA (TOTP) for privileged roles, optional otherwise  | DONE   | `identity/two-factor/*` — enrolment, confirmation, login completion, recovery codes, disable; `two_factor_challenges` purpose binding; suite tests |
| P2-12 | Global exception filter emitting the documented `ApiErrorBody` | DONE   | `common/all-exceptions.filter.ts`, registered as `APP_FILTER`; live responses now carry `correlationId` (closes review finding L1)                 |

Verified against a real authenticator algorithm, not a mock: RFC 6238 vectors in `totp.test.ts`; the Prisma repositories for both new tables are untested against a live database (B-2), as with slice 1.

### Remaining Phase 2 work

| ID    | Task                                                                 | Depends on | Notes                                                                                                                                            |
| ----- | -------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| P2-03 | Password reset with hashed single-use tokens                         | P2-02      | DONE (unit-level): `identity/password-reset/*`, both endpoints, Redis throttle, sessions revoked; DB flow unrun (B-2)                            |
| P2-06 | Audit service and append-only `audit_events`                         | P2-02      | DONE (unit-level): trigger-enforced append-only, redaction, `GET /audit-events`, emitters in auth/2FA                                            |
| P2-07 | Settings store and typed settings API                                | P2-01      | DONE (unit-level): typed registry + `GET                                                                                                         | PATCH /settings`, audited |
| P2-08 | Notification foundation: adapters, OTP service, outbox, relay, queue | —          | DONE (unit-level): outbox, relay, OTP, log sender, and the Redis-backed sliding window for sign-in, reset and OTP (H1 closed)                    |
| P2-09 | Worker queue processors with retries and dead letters                | P2-08      | DONE (unit-level): BullMQ processor, ledger retries, `DEAD` after 8 attempts, stale-lock recovery                                                |
| P2-10 | Admin shell, navigation, shared UI components                        | P2-02      | DONE (unit-level): login → challenge → code, enrolment screen, settings and audit pages, permission-filtered nav                                 |
| P2-11 | Locale infrastructure (en/bn, `Intl`, per-locale slugs, +880 input)  | DONE       | `@bd/contracts` formatting + per-locale slugs on `categories`/`brands`/`products` (`0007_catalog`, ADR-020); storefront routes under `/[locale]` |

## Phase 3 — Catalog and storefront — GATE PASSED 2026-12-05 (five items carried)

Gate evidence: `reviews/phase-3/gate-review.md` and
`reviews/phase-3/verify-20261205T022632Z.log` — seven of seven checks pass, 207 tests,
schema diff equals `0001`–`0007` (30 tables, 11 enums), scope check passes.

| ID    | Task                                                                                  | Status | Evidence                                                                                       |
| ----- | ------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------- |
| P3-01 | Catalog schema and `0007_catalog` migration                                           | DONE   | `prisma/schema.prisma`, `migrations/0007_catalog`; diff-verified, not applied locally (B-2)    |
| P3-02 | Per-locale translation storage, slug generation and `bn` → `en` fallback              | DONE   | `catalog.domain.ts` (`slugify`, `uniqueSlug`), `resolveTranslation`; 21 domain tests           |
| P3-03 | Admin catalog API: categories, brands, products, options, variants, media, publishing | DONE   | `catalog.admin.service.ts`, `catalog-admin.controller.ts`; audited, permission-gated           |
| P3-04 | Public catalog API: tree, listing with filters/pagination, detail by locale slug      | DONE   | `catalog.query.service.ts`, `catalog.controller.ts`; `@Public()`, drafts excluded in SQL       |
| P3-05 | Shared catalog contracts and Zod input validation                                     | DONE   | `packages/contracts/src/catalog.ts`, `packages/validation/src/index.ts`                        |
| P3-06 | Storefront: home, category, product detail, search, bilingual routing and states      | DONE   | `apps/storefront/app/(site)/[locale]/**`; builds; live rendering not verified (no API/DB here) |
| P3-07 | Admin catalog list with review/publish actions                                        | DONE   | `apps/admin/app/(admin)/catalog/page.tsx`, nav entry; builds; not exercised against a database |
| P3-08 | Admin product editor (create/edit form for translations, options, variants)           | DONE   | `apps/admin/components/product-form.tsx`, `/catalog/new`, `/catalog/[id]`; 11 mapping tests    |
| P3-09 | Seed demo catalog (clearly labelled) for local storefront review                      | DONE   | `prisma:seed:demo` + guard; both refusal paths executed; 10 tests                              |

### Carried from the Phase 3 gate (must close before the Phase 10 launch gate)

| ID    | Task                                                             | Status  | Why it is open                                                                                                                                        |
| ----- | ---------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| P3-15 | Significant-edit approval while the published version stays live | DONE    | `product_change_requests` (`0009`), `product-approval.domain.ts` + 11 tests, approve/reject endpoints, `/catalog/change-requests` admin page; ADR-023 |
| P3-13 | `sitemap.xml`, `robots.txt`, product JSON-LD                     | TODO    | Technical-SEO half of Phase 3 never reached (M1)                                                                                                      |
| P3-14 | `SearchService` extraction and a measured search spike           | TODO    | Needs PostgreSQL and a realistic row count (M2, B-2)                                                                                                  |
| P3-10 | OpenAPI for settings, audit and password-reset routes            | TODO    | Catalog paths are documented; these three are not (M3)                                                                                                |
| P3-11 | Media upload to object storage                                   | BLOCKED | Needs bucket credentials the owner has not supplied (M4, P9)                                                                                          |
| P3-12 | Cookie centre                                                    | TODO    | Scheduled with the Phase 9 consent work                                                                                                               |

## Phase 4 — Inventory — IN PROGRESS (slice 2 done, gate not run)

| ID    | Task                                                               | Status | Evidence                                                                                                                                  |
| ----- | ------------------------------------------------------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| P4-01 | `stock_levels` / `stock_movements` / `stock_reservations` + `0008` | DONE   | migration `0008_inventory`; diff-verified, not applied locally (B-2)                                                                      |
| P4-02 | Atomic reserve/release/deduct with `on_hand >= reserved >= 0`      | DONE   | `inventory.service.ts` conditional `UPDATE`; 27 domain tests                                                                              |
| P4-03 | Admin adjustment with reason, before/after values and audit        | DONE   | `POST /admin/inventory/stock/:variantId/adjust`; audited                                                                                  |
| P4-04 | CSV bulk quantity update                                           | DONE   | `parseStockCsv` + `POST /stock/bulk`, per-line failures                                                                                   |
| P4-05 | Low-stock thresholds and restock subscriptions                     | DONE   | `restock_subscriptions` (`0010`), public subscribe endpoint, `InventoryAlertsService`, `restock_available` template; 11 alert tests       |
| P4-06 | Expiry and nightly reconciliation jobs                             | DONE   | `apps/worker/src/inventory.jobs.ts` + 5 scheduler tests; env-tunable intervals                                                            |
| P4-07 | Variant reconciliation for edits (ADR-020 deferral)                | DONE   | `planVariantReconciliation` + 6 tests; `reconcileVariants` keeps variant rows (and their stock) by SKU, refuses removing stocked variants |
| P4-08 | Admin stock screens (list, adjust, movements, bulk CSV)            | TODO   | API ready (`/admin/inventory/**`); no UI yet                                                                                              |

## Cross-phase backlog

P3 catalog · P4 inventory · P5 checkout/orders · P6 payments · P7 courier · P8 returns/refunds · P9 content/reports · P10 hardening — see `WORKPLAN.md` section 8.
