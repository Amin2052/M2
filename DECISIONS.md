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

## Known accepted risk — `npm audit` high advisory

**Date:** 2026-12-03 · **Status:** ACCEPTED (temporary, tracked)

`npm audit` reports three high-severity entries, all one advisory: a ReDoS in `effect@<=3.22.0` (`GHSA-7589-6fvf-x4pw`) reached through `prisma → @prisma/config → effect`. It affects the Prisma CLI's config parsing (development/build time), not the deployed application runtime.

`npm audit fix --force` would downgrade to `prisma@6.12.0`, violating the workplan's Prisma 7 requirement; a forced override to `effect@4` is untested against Prisma 7. Decision: keep Prisma 7.10.1, keep the CLI out of production images, and re-check when Prisma 7.x ships an updated `@prisma/config`. Reversal cost: low.

---

## Open owner-input decisions

D-4, D-5, D-7, D-8, D-13, D-14, D-15, D-17, D-18, D-19 require real-world facts or legal authority. They stay `OPEN` with safe configuration defaults and are listed in `OWNER_ACTIONS.md`. The agent must not invent their answers.
