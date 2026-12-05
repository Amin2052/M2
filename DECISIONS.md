# DECISIONS

Format: ID · date · status · context · options · choice · rationale · reversal cost.
Status values: `ACCEPTED`, `AUTO-DECIDED (provisional)`, `OPEN (owner input)`.

---

## ADR-001 — Monorepo with npm workspaces

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** Four deployables (storefront, admin, API, worker) and shared contracts, validation and design tokens. The workspace runtime provides Node 24 and npm 11; pnpm is not installed.

**Options.** (a) npm workspaces, (b) pnpm workspaces, (c) Turborepo/Nx on top.

**Choice.** npm workspaces with explicit ordered root scripts. TypeScript project references and a task orchestrator are deferred until the build graph is large enough to justify them.

**Rationale.** npm ships with the runtime (no extra global install or network trust decision), honours the committed `package-lock.json`, and keeps the CI surface small. Explicit ordering makes the package-before-app build dependency obvious to any agent.

**Reversal cost.** Low — workspace globs, package names and imports stay the same if we later adopt pnpm or Turborepo.

---

## ADR-002 — TypeScript 6.0.3 rather than 7.0.2

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** The registry's `typescript@latest` is 7.0.2 (the native compiler). NestJS relies on `experimentalDecorators` plus `emitDecoratorMetadata` for dependency injection.

**Options.** (a) TypeScript 7.0.2 latest, (b) TypeScript 6.0.3.

**Choice.** TypeScript 6.0.3 for now; revisit when NestJS documents full support for the 7.x compiler.

**Rationale.** DI metadata emission is the one compiler feature a false step would break silently at runtime rather than at build time. 6.0.3 is a supported bridge release and builds cleanly here. This is a pin of the current stable line, not an outdated version.

**Reversal cost.** Low — one root devDependency and a rebuild.

---

## ADR-003 — Prisma 7 pinned, datasource URL in `prisma.config.ts`

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** `prisma@latest` resolves to `8.0.0-rc.39`. The workplan requires Prisma 7. Prisma 7 also moved the datasource URL out of `schema.prisma` into `prisma.config.ts`.

**Options.** (a) Prisma 8 RC, (b) Prisma 7.10.1.

**Choice.** `prisma@7.10.1` (CLI) with `prisma.config.ts` supplying `datasource.url` from `DATABASE_URL`; generator `prisma-client` writes to `apps/api/src/generated/prisma` (git-ignored). `@prisma/client@7.10.1` will be added when the first module consumes the client in Phase 2.

**Rationale.** An RC CLI has no stability guarantee for migrations and the workplan forbids the unpinned package. Keeping generated code out of Git keeps the repository clean; `prisma generate` runs at build time.

**Reversal cost.** Medium — schema-compatible, but the client import path changes if we adopt Prisma 8.

---

## ADR-004 — Baseline migration contains only extensions and `settings`

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** Phase 1 requires migrations that apply to a clean database, but domain tables belong to the phases that own their rules.

**Choice.** `0001_init` enables `pg_trgm` and `citext` and creates `settings` (the Phase 2 settings store prerequisite). Every domain table arrives with its own phase's migration.

**Rationale.** Avoids encoding business rules in SQL before they are specified, while proving the migration pipeline.

**Reversal cost.** Low — additive migrations only.

---

## ADR-005 — Verified dependency baseline

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

Verified against the npm registry on 2026-12-03:

| Package                                | Version                             | Note                                               |
| -------------------------------------- | ----------------------------------- | -------------------------------------------------- |
| Node.js                                | 24.22.1 (runtime), `>=20.9` engines | Next.js 16 requires 20.9+                          |
| next                                   | 16.5.0                              | latest stable, supported through at least Oct 2027 |
| react / react-dom                      | 19.3.1                              | required by Next 16                                |
| @nestjs/common, core, platform-express | 12.6.3                              | latest stable                                      |
| prisma (CLI)                           | 7.10.1                              | 8 is an RC — rejected                              |
| @prisma/client                         | 7.10.1                              | added in Phase 2 with the first client use         |
| typescript                             | 6.0.3                               | see ADR-002                                        |
| tailwindcss / @tailwindcss/postcss     | 4.3.5                               | CSS-first config                                   |
| zod                                    | 4.6.7                               | shared schemas                                     |
| vitest                                 | 5.1.2                               | unit/integration runner                            |
| eslint / typescript-eslint             | 10.16.0 / 8.74.0                    | flat config                                        |
| PostgreSQL / Redis                     | 17-alpine / 7-alpine                | Docker Compose                                     |

**Reversal cost.** Low per package; lockfile is committed.

---

## ADR-006 — Install scripts disabled by default

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** Workplan section 9.8 requires install scripts to be disabled with an explicit allow-list; npm has no allow-list feature.

**Choice.** `.npmrc` sets `ignore-scripts=true`. Any package that genuinely needs a postinstall step must be allow-listed explicitly in `.npmrc` with a documented reason. `prisma generate` is an explicit build step, not an implicit postinstall.

**Rationale.** Closes the most common supply-chain execution path without weakening the checks.

**Reversal cost.** Low.

---

## ADR-007 — GitHub Actions pinned to commit SHAs

**Date:** 2026-12-03 · **Status:** ACCEPTED

`actions/checkout@11d5960a326750d5838078e36cf38b85af677262` and `actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020` (resolved from the v4 tags via the GitHub API on 2026-12-03). Dependency caching uses setup-node's built-in `cache: npm` rather than a separate cache action. Workflow permissions are `contents: read`.

---

## ADR-008 — Payment and messaging providers start behind mock/log adapters

**Date:** 2026-12-03 · **Status:** AUTO-DECIDED (provisional) · **Owner review:** yes (D-13, D-16)

**Choice.** `PAYMENT_PROVIDER=mock`, `COURIER_PROVIDER=mock`, `SMS_PROVIDER=log`, `EMAIL_PROVIDER=log` are the defaults. Adapter interfaces and contract tests are built to tier **T1 MOCK/CONTRACT-VERIFIED**; real credentials are an owner action. No provider is described as integrated until T2 is reached.

**Rationale.** Merchant eligibility, contracts and sender-ID registration are hard stops (P9).

**Reversal cost.** Low — adapters are configuration-selected.

---

## Provisional business decisions

| ID   | Decision                          | Provisional value                                                                                                                                                                               | Why it is safe                                                         | Owner action                                       |
| ---- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------- |
| D-1  | Reservation point / TTL / release | Reserve at order creation for prepaid and COD; prepaid TTL 20 minutes configurable; hold while payment pending; release on failure/expiry; re-reserve on late payment or move to reconciliation | Follows workplan section 6.3 recommended default; TTL is configuration | Confirm TTL with operations                        |
| D-2  | Single stock pool                 | Single pool per variant                                                                                                                                                                         | Explicit workplan default; multi-location is a scope change            | Confirm no multi-warehouse plan                    |
| D-3  | Cancellation rights               | Admin-only until shipped; customer request before processing                                                                                                                                    | Reversible policy flag                                                 | Confirm customer self-service rights               |
| D-6  | Currencies                        | BDT charge; display-only conversion for admin-enabled currencies                                                                                                                                | Cannot change the charged amount                                       | Choose display currencies                          |
| D-9  | Verified-session lifetime         | 30-minute HttpOnly cookie for lookup/wishlist/return sessions                                                                                                                                   | Short and revocable                                                    | Confirm if longer is needed                        |
| D-10 | COD policy                        | COD enabled, OTP-verified phone, admin-configurable maximum amount, default cap 5,000 BDT                                                                                                       | Conservative and configurable                                          | Set real cap/eligibility                           |
| D-11 | Email at checkout                 | Optional; SMS primary                                                                                                                                                                           | Matches Bangladesh usage; no data loss                                 | Confirm                                            |
| D-12 | Review eligibility                | Any customer may submit; moderation required; verified-purchase flag shown when linked to an order item                                                                                         | Cannot mislead customers                                               | Confirm policy                                     |
| D-16 | SMS/email providers               | Log adapter until credentials exist                                                                                                                                                             | No real messages sent                                                  | Select provider, register sender ID, verify domain |

---

## ADR-009 — Staff authentication: Argon2id, opaque session tokens, server-side permissions

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** Workplan section 7 requires separate staff authentication, Argon2id, HttpOnly/SameSite cookies, session rotation and revocation, rate limiting, deny-by-default authorisation, and mandatory 2FA for privileged roles.

**Options for password hashing.** (a) `argon2` (node-gyp, needs a postinstall build step), (b) `@node-rs/argon2` 2.2.2 (Rust reference implementation shipped as prebuilt N-API binaries), (c) `hash-wasm` (pure WASM).

**Options for session state.** (a) signed JWT with a short expiry, (b) opaque random token with the SHA-256 digest stored in `sessions`.

**Choice.** `@node-rs/argon2` (Argon2id, 19 MiB / t=2 / p=1, configurable through `STAFF_ARGON2_*`) plus opaque 256-bit session tokens whose SHA-256 digest is the only thing stored. Sessions live in the database with an absolute TTL (`STAFF_SESSION_TTL_MINUTES`, default 12 hours), a `revoked_at`/`revoked_reason` pair and `last_used_at` touched at most once a minute. The cookie is `HttpOnly`, `SameSite=Lax`, `Secure` in production.

**Rationale.** `@node-rs/argon2` needs no install script, so it works with `.npmrc` `ignore-scripts=true` (ADR-006) — the node-gyp alternative would require allow-listing a build step. Sessions must be revocable on suspension, password change and role change, which a stateless JWT cannot do without a denylist that is itself a session table; the database session is the simpler correct design at this scale. SHA-256 (not Argon2) is right for token hashing because the input is already 256 bits of uniform randomness.

**Consequences.** Cookie-authenticated writes additionally require an allow-listed `Origin` header (`CORS_ALLOWED_ORIGINS`), and `SameSite=Lax` blocks cross-site form posts. Sign-in rate limiting is process-local until Redis-backed limiting lands in P2-08; the per-account database lockout (`STAFF_MAX_FAILED_LOGINS`, `STAFF_LOCKOUT_MINUTES`) is the backstop across instances.

**Reversal cost.** Medium — the hashing algorithm is stored in the hash prefix and upgraded transparently on the next successful sign-in (`needsRehash`); moving to JWT would change the guard only.

---

## ADR-010 — Prisma 7 driver adapter, and a placeholder URL for code generation

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** Prisma 7's `prisma-client` generator requires a driver adapter (`PrismaClientOptions` accepts `adapter` or Accelerate, and no longer `datasourceUrl`). `prisma generate` also loads `prisma.config.ts`, which failed in CI and on a fresh checkout because `DATABASE_URL` was absent.

**Choice.** `@prisma/adapter-pg` 7.10.1 over the `pg` driver, constructed from `DATABASE_URL` in `PrismaService`. `prisma.config.ts` falls back to a documented placeholder URL so `generate` works without a database; every command that connects (`migrate deploy`, `db seed`, `studio`) still requires the real value.

**Rationale.** Keeps the Prisma 7 requirement, keeps code generation hermetic, and fails loudly only where a connection is actually needed.

**Reversal cost.** Low — the adapter is one provider in one file.

---

## ADR-011 — Permission catalogue in `@bd/contracts`, seeded by `prisma/seed.ts`

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** Roles need permissions that both the API guards and the admin panel understand, and the six initial roles must exist in every environment.

**Choice.** The catalogue (`PERMISSIONS`), the six system roles (`SYSTEM_ROLES`) and the 2FA sensitivity rule live in `packages/contracts/src/identity.ts`. `apps/api/prisma/seed.ts` upserts permissions and system roles idempotently, removes retired keys (their grants cascade) and contains no employee, credential or business data.

**Rationale.** One source of truth for keys; a typo in a key becomes a type error rather than a silently ignored grant. There are no per-user overrides and no location scoping, per the workplan's scope lock.

**Reversal cost.** Low — renaming a key needs a data migration, which is why keys are treated as stable identifiers.

---

## ADR-012 — TOTP through `otpauth`, AES-256-GCM at rest, purpose-bound challenges

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** Workplan section 2 requires mandatory 2FA for Super Admin and any role holding refund, settings or staff permissions, with hashed single-use recovery codes. Sections 7 and 10 add that credentials are never stored in plaintext, replay must be blocked, and a six-digit space must not be walkable.

**Options for TOTP.** (a) `otpauth@9.6.0` (pure ESM/CJS, one dependency — `@noble/hashes`), (b) `otplib@13.6.0` (larger tree), (c) hand-rolled RFC 6238 on `node:crypto`.

**Options for the login continuation.** (a) issue a restricted session before the factor is checked, (b) issue a short-lived single-use challenge and no session until the factor succeeds.

**Choice.** `otpauth` with SHA-1 / 6 digits / 30 seconds and a ±1 step window; the secret is encrypted with AES-256-GCM under `APP_ENCRYPTION_KEY` (32 bytes, base64); the completion step uses a purpose-bound (`LOGIN` / `ENROLMENT`) challenge stored as a SHA-256 digest in `two_factor_challenges`, valid for 5 or 10 minutes and burned after 5 wrong codes. Accepted TOTP steps are recorded in `two_factor_methods.last_used_step` and rejected by `afterCounter`, so a code cannot be replayed inside its window. Recovery codes are 16 characters from a 32-symbol alphabet (80 bits), shown once, stored as SHA-256 digests in `two_factor_recovery_codes` and marked used on acceptance.

**Rationale.** `otpauth` is small, maintained and implements the RFC rather than us inventing one; `@noble/hashes` is the audited HMAC underneath. Option (b) for the continuation means a stolen password never yields a session: there is no session row to leak, revoke or forget to restrict. The challenge table costs one row per sign-in attempt and makes purpose confusion (using an enrolment ticket to log in, or vice versa) a hard error.

**Consequences.** `APP_ENCRYPTION_KEY` must be provisioned by the owner in every real environment; when it is absent the 2FA endpoints answer 503 `TWO_FACTOR_UNAVAILABLE` instead of degrading quietly, so no session is ever issued without a working second factor. Rotating the key invalidates stored secrets (employees re-enrol).

**Reversal cost.** Medium — the algorithm and parameters travel with the stored secret only in the authenticator URI, so a future change requires re-enrolment.

---

## ADR-013 — Global exception filter produces the documented error envelope

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** `ApiErrorBody` declares `{ code, message, correlationId, fieldErrors? }`, and the Phase 2 slice-1 review (finding L1) noted that thrown exceptions did not carry `correlationId`.

**Choice.** `AllExceptionsFilter` is registered as `APP_FILTER`. It reads the correlation ID the middleware stored on `response.locals`, preserves a structured `{ code, message, fieldErrors }` body from a thrown `HttpException`, derives a code from the status for string exceptions, and answers any unhandled error with a generic 500 `INTERNAL_ERROR` while logging the real message and stack under the same correlation ID.

**Rationale.** One place decides what a client sees, so a driver error, a query fragment or a path can never leak, and an operator can join a user report to a log line by correlation ID alone.

**Reversal cost.** Low.

---

## Known accepted risk — `npm audit` high advisory

**Date:** 2026-12-03 · **Status:** ACCEPTED (temporary, tracked)

`npm audit` reports three high-severity entries, all one advisory: a ReDoS in `effect@<=3.22.0` (`GHSA-7589-6fvf-x4pw`) reached through `prisma → @prisma/config → effect`. It affects the Prisma CLI's config parsing (development/build time), not the deployed application runtime.

`npm audit fix --force` would downgrade to `prisma@6.12.0`, violating the workplan's Prisma 7 requirement; a forced override to `effect@4` is untested against Prisma 7. Decision: keep Prisma 7.10.1, keep the CLI out of production images, and re-check when Prisma 7.x ships an updated `@prisma/config`. Reversal cost: low.

---

## Open owner-input decisions

D-4, D-5, D-7, D-8, D-13, D-14, D-15, D-17, D-18, D-19 require real-world facts or legal authority. They stay `OPEN` with safe configuration defaults and are listed in `OWNER_ACTIONS.md`. The agent must not invent their answers.

---

## ADR-014 — The audit trail is append-only in the database, not by convention

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** Workplan section 7 requires an audit log the application cannot rewrite. A service that simply never calls `update` is one refactor away from losing that property.

**Choice.** `audit_events` carries a `BEFORE UPDATE OR DELETE` trigger that raises an exception. The API writes rows through `AuditService`, which redacts anything whose key looks like a credential (password, token, code, secret, hash, cookie) before insert and never throws into the caller's path — a failed audit write is logged, not surfaced as a sign-in failure. Reads go through `GET /api/v1/audit-events`, keyset-paginated on `(occurred_at, id)` and gated by `audit.view`.

**Rationale.** The guarantee is enforced where it cannot be bypassed, and the read path cannot become a second copy of the secrets the rest of the system keeps out of the database.

**Reversal cost.** Medium: dropping the trigger requires a migration and destroys the property.

---

## ADR-015 — Retry state lives in the outbox ledger, not in the queue

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** Notifications must survive a provider outage, a worker crash and a queue flush.

**Choice.** The API writes `outbox_events` rows (topic, JSON payload, `available_at`) in the same transaction as the change that produced them. A worker relay claims due rows with `FOR UPDATE SKIP LOCKED`, increments `attempts`, enqueues a single-attempt BullMQ job, and the processor marks the row `PROCESSED` (clearing the payload, so a one-time code does not stay in the database) or `FAILED` with an exponential `available_at`. The eighth failed attempt parks the row as `DEAD`. Rows stuck `PROCESSING` past a lock timeout are returned to `FAILED` on a timer.

**Rationale.** One authoritative record of what happened to every event, independent of Redis, and retries that survive a queue flush. BullMQ provides concurrency and backpressure only.

**Reversal cost.** Low: the ledger is a plain table.

---

## ADR-016 — Settings are a typed registry, not free-form key/value

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** The Phase 1 `settings` table is untyped JSON.

**Choice.** `apps/api/src/settings/settings.registry.ts` declares every key with a Zod schema and a default. Reads merge stored rows over the defaults and **ignore** a stored value that no longer validates, so a hand-edited row degrades to documented behaviour instead of breaking a page. A patch is validated per key, unknown keys are rejected (`UNKNOWN_SETTING`), and each effective change is audited with before/after values. The admin form is generated from the API response, so adding a setting needs no client change.

**Rationale.** Validation at the boundary, one source of truth for shape, and no silent corruption from an out-of-date row.

**Reversal cost.** Low.

---

## ADR-017 — Money is integer poisha; formatting belongs to the locale module

**Date:** 2026-12-03 · **Status:** ACCEPTED · **Owner review:** no

**Context.** BDT prices must never drift, and the system must render English and Bangla.

**Choice.** Every monetary value in the database and API is an integer number of poisha (1 BDT = 100 poisha). `packages/contracts/src/locale.ts` formats it with `Intl` (`৳1,284.50`), converts digits for `bn`, formats dates in `Asia/Dhaka`, and normalises `017…`, `880…` and `+880…` phone input to E.164. Notification copy lives in `packages/contracts/src/notifications.ts` so the API, worker and (later) admin preview render identical text.

**Rationale.** No floating point in money, one locale implementation for three apps, and no chance of the SMS and the screen disagreeing.

**Reversal cost.** Low for formatting; a money-unit change would be a migration.

---

## ADR-018 — Rate limiting is one Redis sliding window, with a local fallback

**Date:** 2026-12-04 · **Status:** ACCEPTED · **Owner review:** no

**Context.** Review finding H1: the sign-in throttle was a per-process `Map`, so N API instances multiplied every effective limit by N. The same control is needed for password-reset requests and phone-OTP issuance.

**Choice.** A single `RateLimiter` port (`common/rate-limit/`) with two implementations. `RedisRateLimiter` runs one Lua script per attempt: it reads `TIME` inside Redis (so every instance shares a clock), trims a sorted set to the window, counts it, and — only when every key is under its limit — appends one member per key and refreshes the TTL. One call, one round trip, atomic, no read-modify-write race. Keys are purpose-qualified (`login:id:…`, `login:ip:…`, `password-reset:…`, `otp:…`) under `REDIS_KEY_PREFIX` so buckets cannot collide. `InMemoryRateLimiter` is used for tests and when `REDIS_URL` is unset.

**Failure policy.** If Redis errors, the call degrades to the process-local limiter and logs a warning instead of rejecting every sign-in. A Redis outage therefore weakens protection from per-cluster to per-process; it never removes it, and the database per-account lockout still applies. A production start without `REDIS_URL` warns for the same reason.

**Rationale.** Redis was already in the stack for BullMQ; a sliding window in a script is more accurate than a fixed-window `INCR`/`EXPIRE` pair and needs no extra service. Failing open on infrastructure error keeps staff able to sign in during an outage, which is the failure mode an operator can actually recover from.

**Consequences.** The API now depends on `ioredis` directly. Blocked attempts record nothing, so a flood cannot extend a victim's window. `REDIS_KEY_PREFIX` keeps preview and production buckets apart when they share a server.

**Reversal cost.** Low: callers depend on the port, not on Redis.

## ADR-019 — A phase gate may close with an owner-configured provider, not an owner-integrated one

**Date:** 2026-12-04 · **Status:** ACCEPTED · **Owner review:** no

**Context.** Review finding H2 said the Phase 2 gate must not close while password reset has no working mail transport. The repository cannot obtain an email provider: creating the account, accepting its terms and holding its credentials are owner actions (`AGENTS.md` P9, P14). Nothing in the code is missing — there is a sender port, a log implementation that refuses to run in production, templates in `@bd/contracts`, and an outbox topic.

**Choice.** Treat the mail provider the same way as the payment, courier and SMS providers: the adapter and its contract tests are the deliverable, and the credential is an owner action tracked in `OWNER_ACTIONS.md`. H2 is closed by decision and reopened as a launch blocker, not a Phase 2 blocker. Every phase report states the tier: T1 until a real provider is configured.

**Rationale.** Holding the whole build behind a credential the agent is forbidden to create would stall Phases 3–10 with no engineering value, and the workplan already models third-party providers as adapters with sandbox/log implementations. The log sender failing loudly in production is what keeps the missing configuration visible instead of silently dropping reset links.

**Consequences.** Password reset, OTP and every notification are T1 until the owner supplies SMTP/API credentials. No phase may be described as production-ready while a required provider is unconfigured. `reviews/phase-2/gate-review.md` records the same decision.

**Reversal cost.** None: adding a real sender is a new class behind the existing port.

## ADR-020 — Catalog text lives in translation tables; publishing is a state machine with snapshots

**Date:** 2026-12-04 · **Status:** ACCEPTED · **Owner review:** no

**Context.** Phase 3 needs bilingual catalog text, per-locale URLs, a review step before content goes live, and a price that cannot be corrupted by floating point. Two storage designs were open (workplan §5): per-locale `*_translations` tables or locale-keyed JSONB validated by Zod.

**Choice.**

1. **Translation tables.** `category_translations`, `brand_translations`, `product_translations`, plus option and option-value translations. `(locale, slug)` is a real unique index, `(parent_id, locale)` is unique, and search can use a per-language trigram index. A missing row is a missing translation the service can fall back from with `resolveTranslation` (`bn` → `en`), not a nullable JSON key nobody validates.
2. **Bangla slugs stay in Bangla.** `slugify` keeps `\p{L}\p{M}\p{N}`; transliterating would produce a URL that is neither language, and UTF-8 paths work in every browser. Bangla vowel signs are combining marks, so `\p{M}` is required or `পুরুষ` becomes `প-র-ষ`.
3. **Publishing is explicit.** `DRAFT → IN_REVIEW → PUBLISHED`, with `PUBLISHED → DRAFT|ARCHIVED` and `ARCHIVED → DRAFT`. `catalog.publish` is a separate permission from `catalog.edit`. A product may only be published when it has an English translation, at least one active variant, a positive integer price, and a compare-at price above the price; the API returns every blocker at once.
4. **Revision snapshot on publish.** Each publish writes `product_revisions` with the full product, translations, variants, options and categories, plus the publishing employee. That is the record of what was approved.
5. **Prices are integer poisha** on `product_variants` (ADR-017), with database `CHECK` constraints; `compare_at_price_poisha` is never lower than the price.
6. **Media rows hold keys, not URLs.** `MEDIA_PUBLIC_BASE_URL` is configuration; without it `url` is `null` instead of an invented host. SVG is not an accepted mime type.
7. **Soft delete.** Categories, brands and products set `deleted_at` and `ARCHIVED`; deleting a category that still has children or products is refused. This keeps order history readable in later phases.

**What is deferred.** Editing a published product keeps it published and does not require re-review; the next publish records a new revision. Stock-aware variant reconciliation replaces the current "replace options and variants together" rule in Phase 4, when inventory rows reference variants. Price sorting is not offered on the product list; the API filters by price range and sorts by publish time.

**Consequences.** Search uses `ILIKE` + trigram indexes on the translated name today; `SearchService` can swap in Meilisearch/Typesense later without changing the routes. Per-locale slugs close P2-11.

**Reversal cost.** Medium for the storage decision (a data migration), low for the rest.

## ADR-021 — Phase 3 closes for sequencing with five named carried items

**Date:** 2026-12-05 · **Status:** ACCEPTED (provisional, owner may override) · **Owner review:** no

**Context.** The Phase 3 gate passes every objective check, but AC-03 is not fully met.
`sitemap.xml`/`robots.txt`/product JSON-LD do not exist (P3-13), there is no `SearchService`
and no measured search spike (P3-14), and — the substantive gap — editing a `PUBLISHED`
product goes live immediately instead of being submitted for approval while the published
version stays live, which workplan §2 requires (P3-15). Two further criteria, keyboard/responsive
and mobile Core Web Vitals, cannot be measured without a browser or data (B-2).

**Choice.** Close the Phase 3 gate as PASS with those five items carried, record them as
findings in `reviews/phase-3/gate-review.md`, and start Phase 4. Do not describe Phase 3 as
finished, and do not let the carried items disappear into phase prose: they are tasks
P3-10 … P3-15 in `TASKS.md` and must all close before the Phase 10 launch gate.

**Rationale.** None of the five touches the inventory, cart, checkout or payment models, so
sequencing them behind Phase 4 changes no schema and blocks no dependency. Holding the whole
build until a browser, a database and a bucket credential exist would stall every later phase
on the same B-2 blocker, which is exactly what ADR-019 refused for the mail provider. The
alternative — claiming Phase 3 complete — would be a false claim, which P11 forbids.

**Consequences.** P3-15 is a required behaviour, not a polish item; it is the first item of the
Phase 3.5 backlog and must land before any catalog is operated by staff. AC-03 stays visible
as partly unmet in `docs/requirements/acceptance-criteria.md`. Every phase report continues to
state the verification tier.

**Reversal cost.** Low: the carried items are additive and none has shipped behaviour to undo.

## ADR-022 — Stock is one pool per variant, changed by conditional `UPDATE` and proved by a ledger

**Date:** 2026-12-05 · **Status:** ACCEPTED · **Owner review:** no

**Context.** Phase 4 has to make overselling impossible without row-level locking in
application code, and has to be able to prove later what changed a balance and why. The
workplan fixes one pool per variant and lists five movement types, but not how the read/write
path is built.

**Choice.**

1. **Three tables, one authority each.** `stock_levels` holds `on_hand`, `reserved` and the
   per-variant low-stock threshold; `stock_movements` is the append-only history of every
   `on_hand` change; `stock_reservations` is the list of claims with a status and an expiry.
   `available` is computed, never stored.
2. **The invariant lives in the `UPDATE`.** A reservation is
   `UPDATE stock_levels SET reserved = reserved + $q WHERE variant_id = $id AND on_hand - reserved >= $q`
   and zero affected rows means "not available". No read-then-write check, so two
   simultaneous requests cannot both pass. The same shape covers release, consumption and
   adjustment, each with its own `WHERE`.
3. **Database CHECKs as the last line.** `on_hand >= 0`, `reserved >= 0`, `reserved <= on_hand`,
   a non-zero movement delta whose before/after values agree with it, and a positive
   reservation quantity. A bug in the service fails loudly instead of corrupting the pool.
4. **One `ACTIVE` reservation per order item**, enforced by a partial unique index. Shipping a
   reservation changes status to `CONSUMED` and writes the `SALE` movement in the same
   transaction; releasing or expiring it only returns `reserved`.
5. **Movements are append-only in the database**, with the same trigger pattern as
   `audit_events`. A ledger that can be edited proves nothing.

**Consequences.** Every change to `on_hand` must go through `InventoryService`; direct Prisma
writes to `stock_levels` would be caught by the nightly reconciliation but should not exist.
Bulk CSV import applies rows one at a time and reports per-row failures rather than aborting
the file, which is the behaviour an operator correcting 1000 rows needs.

**Reversal cost.** Medium: the reservation model is what checkout assumes from Phase 5 onward.

---

## ADR-023 — Significant edits to a published product queue for approval

**Date:** 2026-12-05 · **Status:** AUTO-DECIDED (provisional) · **Owner review:** no

**Context.** `WORKPLAN.md` §2 requires a review step before customer-facing changes reach the live
storefront. Until now `PATCH /admin/catalog/products/:id` applied every field immediately, so an
editor could change a price or the product text on a published page with no second pair of eyes
(the H1 finding in `reviews/phase-3/gate-review.md`, task P3-15).

**Options.** (a) A separate draft copy of every catalog table, promoted on approval. (b) A
change-request queue that stores the validated update payload and applies it on approval. (c)
Version snapshots only, with a manual revert after the fact.

**Choice.** (b). `product_change_requests` holds the validated `ProductUpdateInput` as `jsonb`, the
changed field names, a human summary, the requester and the review outcome. Only one `PENDING`
request per product is allowed (partial unique index), so two editors cannot overwrite each other's
queue entry. Approval re-validates the payload against the catalog of that day, applies it and writes
the next `product_revisions` snapshot in one transaction. Rejection requires a note and leaves the
live rows untouched.

**Why not (a).** A parallel draft table set would duplicate sixteen tables, and every reader — public
API, admin, search, sitemap — would have to choose between "live" and "draft" correctly. The payload
queue has exactly one reader path and no schema duplication.

**Why not (c).** A revert restores data but not the review: the storefront would still show the
unapproved price for the minutes or hours before someone notices.

**Scope of "significant".** Every field `productUpdateSchema` exposes — text/SEO, variants and
prices, options, categories, brand — is significant, because all of it is customer-facing. Drafts,
products in review and archived products still update immediately: nobody can see them. A new
update field must be classified in `SIGNIFICANT_EDIT_FIELDS` before it can reach a published page.

**Consequences.** The admin editor reports `applied: false` and the UI says the change is pending.
There is no field-level diff view yet (the reviewer sees the field list and the summary). Deleting a
published product is still immediate and audited; deletion is a catalogue-wide action rather than an
edit, and a future "request deletion" flow would use the same table.

**Reversal cost.** Medium: the queue is the write path for published products from here on.

---

## ADR-024 — Inventory maintenance in the worker; restock mail through the outbox

**Date:** 2026-12-05 · **Status:** AUTO-DECIDED (provisional) · **Owner review:** no

**Context.** P4-06 needs reservation expiry and a period reconciliation to run without a human, and
P4-05 needs a customer-facing "back in stock" message. Two constraints decide the shape: the worker is
a separate deployable, and the API must never block a request on a mail provider.

**Options.** (a) A cron container calling HTTP endpoints on the API. (b) Timers inside the worker
using its own `pg` pool. (c) A BullMQ repeatable job, which needs Redis.

**Choice.** (b), with (c) available later. `InventoryScheduler` runs `releaseExpired` every 60 s and
`reconcile` every 6 h (`INVENTORY_EXPIRY_INTERVAL_MS`, `INVENTORY_RECONCILE_INTERVAL_MS`). Each pass
is guarded so a slow reconciliation cannot pile up behind itself, and a failing pass is logged
without stopping the timer. Expiry claims rows with `FOR UPDATE SKIP LOCKED` and returns the reserved
quantity to `stock_levels` in the same transaction.

**Restock mail.** A stock change that makes a variant sellable again writes one outbox row per
`ACTIVE` subscription and marks those rows `NOTIFIED`; the existing worker relay and BullMQ processor
deliver them. If the outbox write fails, the subscriptions stay `ACTIVE` and the next restock retries,
which is the failure mode we want.

**Consequences.** Expiry runs without Redis, and reconciliation results are logs only (no alerting
provider is configured — that is an owner action). Expiry in the worker does not itself email
subscribers, because it only ever frees reserved stock rather than adding new stock; a real restock
(adjustment or CSV import) does.

**Reversal cost.** Low: the jobs are one class with two methods and no queue contract.
