# Phase 3 gate review — catalog, storefront and the publishing workflow

**Commits reviewed:** `cfa8cbf` (schema, publishing workflow, read API) · `751c5c3`
(storefront + admin catalog list) · `5701cc2` (admin product editor, guarded demo seed)
**Branch:** `freebuff/ad6722a2a2d49ef56b979b97`
**Date:** 2026-12-05
**Independence:** `LIMITED-INDEPENDENCE` — the same agent implemented Phase 3 and wrote this
gate pass from a fresh read of the committed diff and fresh command output. No separate
reviewer capability exists in this environment (`AGENTS.md` P4). The verdict rests on the
deterministic scripts and the evidence log, not on the implementer's summary.
**Evidence log:** `reviews/phase-3/verify-20261205T022632Z.log` (raw output of every check).

## Scope covered by this gate

| Task  | Deliverable                                                                        | Status                    |
| ----- | ---------------------------------------------------------------------------------- | ------------------------- |
| P3-01 | `0007_catalog` migration: 16 tables, 22 foreign keys, handwritten invariants       | DONE (not applied, B-2)   |
| P3-02 | Translation tables, per-locale slugs, `bn` → `en` fallback                         | DONE                      |
| P3-03 | Admin catalog API: categories, brands, products, options, variants, media, publish | DONE (unit-level)         |
| P3-04 | Public catalog API: category tree, listing with filters, detail by locale slug     | DONE (unit-level)         |
| P3-05 | Shared contracts and Zod validation for every catalog route                        | DONE                      |
| P3-06 | Storefront: home, category, product, search, not-found, bilingual                  | DONE (built, unrendered)  |
| P3-07 | Admin catalog list with review/publish/unpublish and category publishing           | DONE (unit-level)         |
| P3-08 | Admin product editor (translations, options, variants, prices, SEO)                | DONE                      |
| P3-09 | Guarded demo catalog seed for local storefront review                              | DONE (guard executed)     |
| P3-10 | OpenAPI for the remaining Phase 2 routes (settings, audit, reset)                  | OPEN — carried (P3-10)    |
| P3-11 | Media upload to object storage                                                     | OPEN — needs credentials  |
| P3-12 | Cookie centre                                                                      | OPEN — carried to Phase 9 |
| P3-13 | `sitemap.xml`, `robots.txt`, product structured data                               | OPEN — carried (P3-13)    |
| P3-14 | `SearchService` extraction and the search spike                                    | OPEN — needs PostgreSQL   |
| P3-15 | Significant-edit approval while the published version stays live                   | OPEN — carried (P3-15)    |

`unit-level` means the code paths and their tests pass, but the PostgreSQL-backed flow has
not been executed in this VM (B-2). It is not a claim of T2 verification.

## Commands run and their actual results

All run on 2026-12-05 from the repository root, Node 24.22.1 / npm 11.19.1.

| Command                                                                                      | Result                                                                                          |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `scripts/verify-phase.sh 3` (format, lint, typecheck, test, build, secret scan, scope check) | `PHASE 3 GATE: PASSED` — 7/7 checks, 0 failures (`reviews/phase-3/verify-20261205T022632Z.log`) |
| `npm run format:check`                                                                       | pass                                                                                            |
| `npm run lint`                                                                               | pass, 0 errors, 0 warnings                                                                      |
| `npm run typecheck`                                                                          | pass, all 7 workspaces (Prisma client regenerated first)                                        |
| `npm test`                                                                                   | pass — API 178 tests in 17 files, worker 6 in 2 files, `@bd/validation` 23 in 2 files = **207** |
| `npm run build`                                                                              | pass — API + worker `tsc`, storefront and admin Next production builds                          |
| `prisma validate`                                                                            | `The schema at apps/api/prisma/schema.prisma is valid`                                          |
| `prisma migrate diff --from-empty --to-schema --script`                                      | 30 `CREATE TABLE`, 33 index statements, 11 `CREATE TYPE`                                        |
| Table list in that diff vs `0001`–`0007` concatenated                                        | identical (30 tables, 11 enums) — no missing or extra table or enum                             |
| `scripts/secret-scan.sh`                                                                     | pass                                                                                            |
| `scripts/scope-check.sh`                                                                     | pass                                                                                            |

The first gate invocation failed with five `not found` errors because `node_modules` had been
removed when the sandbox was restored. `npm ci --no-audit --no-fund` reinstalled 443 packages
from the unchanged lockfile and the gate was re-run from scratch; the log above is that second,
complete run. This is an environment artefact, not a code defect, and it is recorded here
because the gate report must describe what actually happened.

## Acceptance criteria (AC-03)

Documented as `docs/requirements/acceptance-criteria.md`; each line cites the check that
supports it.

| Criterion                                       | Evidence                                                                                                 | Status                           |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Duplicate SKUs and option combinations rejected | `catalog.domain.test.ts` (`unknownOptionKeys`), DB unique indexes, `P2002` → 409 in `guardUnique`        | Met                              |
| Drafts private                                  | `catalog.query.service.ts` filters `status: PUBLISHED` in SQL; public routes are `@Public()` read-only   | Met (unit-level)                 |
| Significant edits do not overwrite live version | Revision snapshots exist, but an edit to a `PUBLISHED` product is applied immediately — no approval step | **Not met** — P3-15              |
| Variants and media render                       | Storefront price-from/compare-at/variant selection; media keys resolved against `MEDIA_PUBLIC_BASE_URL`  | Met (built, unrendered)          |
| Search spike passes                             | Search is `ILIKE` + trigram indexes; no `SearchService`, no measured spike                               | **Not met** — P3-14 (needs a DB) |
| Keyboard and responsive checks                  | Layouts are keyboard-ordered and single-column below `md`; no browser in this VM                         | **Unverified** (environment)     |
| Structured data and sitemap validate            | Neither `sitemap.ts`, `robots.ts` nor JSON-LD exists                                                     | **Not met** — P3-13              |
| Translation fallback                            | `resolveTranslation` + `buildCategoryTree` promote nodes whose parent is hidden; 21 domain tests         | Met                              |
| Mobile Core Web Vitals budgets                  | Not measurable here; no data, no browser                                                                 | **Unverified** (environment)     |

## Findings

### High

**H1 — OPEN: the significant-edit approval flow is not built (P3-15).** Workplan §2 requires
that price, title/description, variant-set and media changes to a published product are
submitted for approval while the published version stays live, with routine edits publishing
immediately. What exists is a sibling of that: a `DRAFT → IN_REVIEW → PUBLISHED` state
machine, a separate `catalog.publish` permission, publish blockers returned as a list, and an
append-only revision snapshot on each publish. Editing a published product therefore changes
what customers see at once, without a second pair of eyes. Implementing the approval queue
needs a pending-change table, a diff against the live revision, and an approve/reject step —
a design decision in its own right, recorded as P3-15 and carried, not silently dropped.

### Medium

**M1 — P3-13: no `sitemap.xml`, `robots.txt` or product JSON-LD.** These are cheap and were
simply not reached; the technical-SEO half of Phase 3 is incomplete.

**M2 — P3-14: no `SearchService` and no search spike.** ADR-020 records `ILIKE` + trigram as
the current mechanism and a swappable future, but the workplan asks for a measured spike
before deciding whether Meilisearch/Typesense is needed, and a measurement requires
PostgreSQL plus a realistic row count (B-2).

**M3 — P3-10: OpenAPI still lacks the Phase 2 slice-3 routes** (`/settings`, `/audit-events`,
password reset). Catalog paths are documented; these three are not.

**M4 — P3-11: media upload is unbuilt.** The admin editor records media that already exists
in the bucket; uploading needs S3 credentials the owner has not supplied (`AGENTS.md` P9).

### Low (accepted)

**L1 — media URLs are `null` without `MEDIA_PUBLIC_BASE_URL`.** Deliberate: a key-only row
must not turn into a broken absolute URL.

**L2 — the admin product editor replaces variants and options wholesale on save.** Correct
today because nothing references a variant yet; ADR-020 records that Phase 4 must turn this
into an upsert-by-SKU reconciliation before inventory rows exist.

**L3 — the demo seed publishes directly, bypassing review.** Intended: it writes only
`(demo)`-labelled rows, refuses without `SEED_DEMO_CATALOG=yes` and always under
`NODE_ENV=production`. Both refusal paths were executed, not inferred.

## Scope check (workplan §1.1)

Phase 3 adds exactly the catalog tables the workplan names — `categories`,
`category_translations`, `brands`, `brand_translations`, `products`, `product_translations`,
`product_categories`, `product_options`, `product_option_translations`,
`product_option_values`, `product_option_value_translations`, `product_variants`,
`variant_option_values`, `product_media`, `product_media_variant_links`,
`product_revisions` — and nothing else. No supplier, procurement, warehouse, transfer,
costing, ledger, approval-engine (catalog publishing is the product's own two-permission
flow), per-user override, customer account or comparison feature. `scope-check.sh` passes.

## Decision

**PASS for the Phase 3 gate, with five carried items.** All seven objective checks pass on a
clean install, the scope boundary is intact, the migration matches the schema exactly, and no
critical defect is open. The gate does not pass on every AC-03 line: P3-13, P3-14 and P3-15
are named above as incomplete, P3-10/P3-11 are open documentation and credential items, and
two criteria (keyboard/responsive, mobile CWV) cannot be measured without a browser or data.

Carrying them is a sequencing decision recorded as ADR-021: none of the five blocks the
inventory model, and each is catalog-surface work that must close before the Phase 10 launch
gate. It is not a claim that Phase 3 is finished — the five open items are the definition of
what remains.

Verification ceiling: **T1 (mock/contract-verified)**. The database, object storage and every
storefront render remain unverified in this VM.

## Carried into later phases

1. **P3-15** significant-edit approval (H1) — the only carried item that is a required
   behaviour rather than a surface or documentation gap.
2. **P3-13** sitemap, robots and product JSON-LD.
3. **P3-14** `SearchService` + measured search spike, once a database exists.
4. **P3-10** OpenAPI for `/settings`, `/audit-events` and password reset.
5. **P3-11** media upload, blocked on bucket credentials (`OWNER_ACTIONS.md`).
6. **B-2** still limits every database-backed claim to T1; CI's `migrations` job is the only
   place the migrations have been applied.
