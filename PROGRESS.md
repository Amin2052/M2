# PROGRESS

**Updated:** 2026-12-04
**Current phase:** Phase 3 — catalog and storefront (schema, API, storefront and admin list done; product editor and demo seed open)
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

## Exact next action

1. Run the **Phase 3 gate**: `scripts/verify-phase.sh 3`, then write
   `reviews/phase-3/gate-review.md` with the real output and the open items (P3-10 OpenAPI
   for the Phase 2 slice-3 routes, P3-11 media upload needs bucket credentials, B-2).
2. Then Phase 4 (inventory): stock levels, append-only movements, reservations, atomic
   adjustments, low-stock alerts and the variant reconciliation that ADR-020 defers.

## Context for the next session

Read `AGENTS.md`, `WORKPLAN.md` sections 5.1 and 9.1–9.5, `DECISIONS.md`
(ADR-009…013), `TASKS.md`, this file, `git log`, and both
`reviews/phase-2/` reports before changing code. `WORKPLAN.md` is a condensed
restatement until the verbatim `CM2.md` is committed (B-1).

## Phase 2, slice 3 — DONE (P2-03, P2-06, P2-07, P2-08, P2-09, P2-10; P2-11 partial)

Written first without running anything, then verified on 2026-12-04. Results:
`format:check` pass, `lint` pass (0 warnings), `typecheck` pass across all seven
workspaces, `test` pass (14 files / 139 tests in the API, 6 in the worker, 12 in
`@bd/validation`, 157 total), `build` pass (API, worker, storefront, admin).
`prisma validate` passes, and `prisma migrate diff --from-empty --to-schema`
matches the hand-written `0001`–`0006`: every table, enum, column and index name
agrees (14 tables, 29 indexes). Read `reviews/phase-2/slice-3-review.md` for the
findings; H1 is closed, H2–H7 remain open and documented.

First-pass defects found and fixed by running the checks: two admin type errors
(`/auth/me` returns a session without `sessionId`; the login outcome has no
discriminator field), a wrong 4+7 digit group in `formatBdPhone`, a `maskPhone`
test that miscounted the hidden digits, and a Redis reply read as an array.

- **Audit (P2-06).** `0004_audit` creates `audit_events` with a `BEFORE UPDATE OR DELETE`
  trigger that raises, so the log is append-only in the database. `AuditService` redacts
  credential-shaped keys, never throws into the caller's path, and backs
  `GET /api/v1/audit-events` (`audit.view`, keyset pagination). Emitters: sign-in success
  and rejection, lockout, 2FA enabled/disabled and second-factor success, password reset
  requested/completed, settings changes, OTP issued/verified/rejected.
- **Password reset (P2-03).** `POST /auth/password-reset/request` answers 202 for every
  identifier and emails a single-use link (30 min, only the SHA-256 digest stored, one live
  link per employee). `POST /auth/password-reset/confirm` stores the new Argon2id hash,
  burns the token, invalidates the rest and revokes every session.
- **Settings (P2-07).** `0005`-free; the Phase 1 `settings` table now has a typed registry
  (`store.*`, `orders.*`, `inventory.*`, `security.*`, `notifications.*`) with per-key Zod
  validation, `UNKNOWN_SETTING` rejection and before/after audit.
- **Notifications and OTP (P2-08).** `outbox_events` is written by the API and
  relayed by the worker. `otp_challenges` stores Argon2id digests, throttles per phone and
  IP, and enforces a global daily SMS cap. No HTTP OTP route is exposed yet; the service is
  for checkout, wishlist and returns. Sign-in, password-reset and OTP limits now share
  the Redis sliding window described in ADR-018, with a process-local fallback when
  `REDIS_URL` is unset or Redis errors.
- **Worker (P2-09).** `apps/worker` now owns the relay and delivery: `FOR UPDATE SKIP
LOCKED` claiming, one BullMQ job per attempt, exponential `available_at`, `DEAD` after
  eight attempts, stale-lock recovery, and payload clearing once delivered. Without
  `REDIS_URL` the relay stays idle and says so at startup.
- **Admin (P2-10).** Shell with permission-filtered navigation, sign-in with the challenge
  step, the mandatory 2FA enrolment screen (setup key, confirmation, one-time recovery
  codes), password reset, generated settings form and the audit table.
- **Locale (P2-11, partial).** `@bd/contracts` gains `locale.ts` (BDT from integer poisha,
  Bangla digits, `Asia/Dhaka` dates, +880 phone normalisation) and `notifications.ts`
  (shared copy). Per-locale storefront slugs wait for the catalog.
- **Migrations `0004`–`0006`** were written by hand and have now been diffed against
  `prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script`: no
  missing or extra table, enum, column or index. They have still never been applied to
  a real database from this VM (B-2).
