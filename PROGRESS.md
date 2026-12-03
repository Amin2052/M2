# PROGRESS

**Updated:** 2026-12-03
**Current phase:** Phase 2 — authentication, admin access, core infrastructure (slice 1 complete)
**Branch:** `freebuff/ad6722a2a2d49ef56b979b97`

## Phase 1 — DONE

Monorepo (storefront, admin, API, worker, three shared packages), strict TypeScript,
ESLint/Prettier, Prisma 7 baseline migration, Docker Compose for PostgreSQL 17 and
Redis 7, SHA-pinned CI, governance and architecture documents. Reviewed under
`reviews/phase-1/`.

## Phase 2, slice 1 — DONE (P2-00, P2-01, P2-02, P2-04)

- `prisma/migrations/0002_identity` adds the eight identity tables: `employees`,
  `roles`, `permissions`, `role_permissions`, `sessions`, `password_reset_tokens`,
  `two_factor_methods`, `login_attempts`, with `citext` lookups, `INET` client
  addresses, and two handwritten `CHECK` constraints.
- `@bd/contracts` now owns the permission catalogue, the six system roles and the
  2FA sensitivity rule; `apps/api/prisma/seed.ts` upserts them idempotently. The
  CI migrations job applies the migration, runs the seed and asserts the counts.
- Argon2id password hashing (`@node-rs/argon2`, OWASP 19 MiB / t=2 / p=1,
  configurable), transparent re-hash on sign-in.
- Staff sign-in, sign-out and `GET /auth/me` with opaque 256-bit session tokens,
  SHA-256 digests at rest, absolute 12-hour TTL, revocation on logout and on
  privilege change, per-account lockout with an expiry that restarts the
  allowance, and a login-history row for every attempt.
- Global `AuthGuard` + `PermissionsGuard` registered as `APP_GUARD`: deny by
  default, `@Public()` only on health, `@RequirePermissions()` requires every
  listed permission, super admins bypass, and cookie-authenticated writes need an
  allow-listed `Origin`.
- Decision records ADR-009 (auth mechanism), ADR-010 (Prisma driver adapter) and
  ADR-011 (catalogue + seed); ERD and OpenAPI updated.

## Verification actually run

| Command                                            | Result                                                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `npm run format:check`                             | pass                                                                                   |
| `npm run lint`                                     | pass, 0 warnings                                                                       |
| `npm run typecheck`                                | pass, all workspaces (Prisma client regenerated first)                                 |
| `npm test`                                         | pass, 77 tests (API 68, worker 1, validation 8)                                        |
| `npm run build`                                    | pass, API + worker tsc, storefront and admin Next builds                               |
| `prisma validate`                                  | pass                                                                                   |
| `prisma migrate diff` vs `0001`+`0002` DDL         | identical apart from handwritten `CHECK` constraints and extensions                    |
| `scripts/secret-scan.sh`, `scripts/scope-check.sh` | pass                                                                                   |
| Live API without a database                        | health 200; `/auth/me` 401; login validation 400 with field errors; `/auth/logout` 401 |

Not verified locally: applying migrations and running the seed against a real
PostgreSQL, and therefore the full credential path (`POST /auth/login` with a
reachable database) — there is no PostgreSQL, Docker or root access in this VM
(B-2). CI covers it and now fails if the seeded counts are wrong.

## Exact next action

Continue Phase 2 with **P2-05 (TOTP enrolment and verification)**, because P2-02
already fails closed for privileged accounts and nothing can sign in as a Super
Admin until enrolment exists.

1. Add `APP_ENCRYPTION_KEY` to the environment contract and an encryption helper
   for the TOTP secret, with tests.
2. TOTP enrol/confirm/verify endpoints, hashed single-use recovery codes and the
   `login` continuation step.
3. Then P2-03 (password reset), P2-06 (audit + global exception filter for L1),
   P2-07 (settings), P2-08/P2-09 (notifications, Redis throttling), P2-10 (admin
   shell), P2-11 (locale).

## Context for the next session

Read `AGENTS.md`, `WORKPLAN.md` sections 5.1 and 9.1–9.5, `DECISIONS.md`
(ADR-009…011), `TASKS.md`, this file, `git log`, and
`reviews/phase-2/slice-1-identity-review.md` before changing code. `WORKPLAN.md`
is a condensed restatement until the verbatim `CM2.md` is committed (B-1).
