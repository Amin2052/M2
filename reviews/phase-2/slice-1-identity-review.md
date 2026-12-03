# Phase 2 · Slice 1 — Identity schema, staff sign-in, permission guards

**Review type:** LIMITED-INDEPENDENCE (fresh-context second pass over the diff,
the tests and their real output; no separate reviewing agent is available in
this environment — see `AGENTS.md` P4)
**Commits reviewed:** `1d1ea09` (feature), `df7f2eb` (lockout fix)
**Branch:** `freebuff/ad6722a2a2d49ef56b979b97`
**Date:** 2026-12-03
**Decision:** **PASS for this slice.** The Phase 2 gate is **not** closed — the
remaining tasks (P2-03, P2-05 … P2-11) are still open.

## What was reviewed

`apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/0002_identity/`,
`apps/api/prisma/seed.ts`, `apps/api/src/identity/**`, `apps/api/src/prisma/**`,
`apps/api/src/common/request-context.ts`, `apps/api/src/app.module.ts`,
`apps/api/src/config/env.ts`, `packages/contracts/src/identity.ts`,
`packages/validation/src/index.ts`, `.github/workflows/ci.yml`, and the diff to
the ERD, OpenAPI, `.env.example`, `DECISIONS.md` (ADR-009…011) and `TASKS.md`.

## Commands run and their real results

| Command                                                      | Result                                                                                                                                                        |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run format:check`                                       | All matched files use Prettier code style                                                                                                                     |
| `npm run lint`                                               | 0 errors, 0 warnings                                                                                                                                          |
| `npm run typecheck`                                          | All workspaces pass (Prisma client regenerated first)                                                                                                         |
| `npm test`                                                   | 77 tests pass — API 68, worker 1, validation 8                                                                                                                |
| `npm run build`                                              | API, worker and both Next.js apps build                                                                                                                       |
| `prisma validate`                                            | Schema valid                                                                                                                                                  |
| `prisma migrate diff --from-empty --to-schema` vs migrations | Identical DDL apart from the two handwritten `CHECK` constraints and the `citext`/`pg_trgm` extensions                                                        |
| `bash scripts/secret-scan.sh`                                | PASSED                                                                                                                                                        |
| `bash scripts/scope-check.sh`                                | PASSED                                                                                                                                                        |
| Live API (port 4101, no database)                            | `GET /health` 200; `GET /auth/me` 401 `AUTHENTICATION_REQUIRED`; `POST /auth/login` bad body 400 with field errors; `POST /auth/logout` without a session 401 |
| `POST /auth/login` with a valid body                         | 500 — no PostgreSQL in this VM, so the credential path could not be exercised end to end                                                                      |

## Findings

### Medium

| ID  | Finding                                                                                                                                                                                                                                                               | Effect                                                                                | Disposition                                                                                                                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| M1  | The identity migration and the seed have **never run against a real PostgreSQL** from this environment (no Docker, no PostgreSQL, no root — B-2). The DDL was compared statement by statement against Prisma's own diff engine, which is strong but is not execution. | A syntax or ordering error in `0002_identity` would only surface in CI.               | CI's migrations job now applies the migration, runs the seed and asserts the seeded role/permission counts. Tracked as B-2. |
| M2  | Sign-in throttling is process-local (`LoginThrottle`), so N API instances multiply the effective per-IP limit by N.                                                                                                                                                   | Brute-force resistance is weaker than the documented intent under horizontal scaling. | Per-account database lockout remains the backstop. Redis-backed limiting is a P2-08 deliverable and recorded in ADR-009.    |

### Low

| ID  | Finding                                                                                                                                                                                                           | Disposition                                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| L1  | Error bodies from the new endpoints omit `correlationId`, which the `ApiErrorBody` contract and `docs/api/openapi.yaml` declare as required (there is no global exception filter yet; pre-existing from Phase 1). | Fix in the next Phase 2 slice with the audit service, so every error passes one filter.     |
| L2  | `LoginThrottle` keeps a bucket per identifier and per IP; a flood of unique IPs grows the map until old buckets are pruned.                                                                                       | Accepted until P2-08 replaces it with Redis; the pruning bound is per-key, not global.      |
| L3  | Every authenticated request issues one permission query and one 2FA-count query on top of the employee and session reads.                                                                                         | Acceptable at current volume; cache permissions on the session when profiling justifies it. |
| L4  | Privileged accounts fail closed with `TWO_FACTOR_ENROLLMENT_REQUIRED` until P2-05 ships enrolment, so a freshly seeded Super Admin cannot sign in yet.                                                            | Intended: it is the safe direction. P2-05 is the immediate next authentication task.        |
| L5  | `staffPasswordSchema` is exported but unused until staff creation and password reset (P2-03/P2-04) land.                                                                                                          | Kept as the single documented password rule; no behaviour depends on it yet.                |
| L6  | The 2FA shared secret column exists but nothing writes to it, and the encryption key (`APP_ENCRYPTION_KEY`) is not yet in the environment contract.                                                               | Add with P2-05 together with the encryption helper and its tests.                           |

### Verified positively

- Passwords are Argon2id (`$argon2id$` prefix asserted), salted per hash, and a
  weaker stored hash is upgraded transparently on the next successful sign-in.
- Only the SHA-256 digest of a session token is stored; the raw token never
  appears in the database, in a log or in the login response body.
- Unknown identifier, wrong password, suspended account and locked account all
  answer the same 401 `INVALID_CREDENTIALS`, and every path performs one Argon2
  verification so the response time does not distinguish them.
- Guards are registered globally as `APP_GUARD` and deny by default: the only
  anonymous route is `@Public() GET /health`. `@RequirePermissions` requires all
  listed permissions, super admins bypass, and a missing actor is denied.
- Cookie-authenticated writes from a foreign `Origin` are rejected (403
  `CSRF_ORIGIN_REJECTED`); bearer-token writes are not origin-checked, which is
  correct because a bearer token is not ambient authority.
- Logout and privilege-change revocation both invalidate the token immediately;
  the login history row is written for success and for every failure reason.
- The failure counter and lock now resolve in one statement and an expired lock
  restarts the allowance — covered by a regression test.

## Scope check

No excluded feature was built: no per-user permission overrides, no location
scoping, no customer accounts, no procurement or inventory surfaces. The eight
identity tables named in the workplan are the only tables added.

## Required before the Phase 2 gate

1. Apply `0002_identity` and run the seed on real PostgreSQL (CI run, or a host
   with Docker) and attach the log.
2. Ship P2-03, P2-05, P2-06, P2-07, P2-08, P2-09, P2-10 and P2-11.
3. Replace L1 with the global exception filter so the documented error envelope
   is true.
