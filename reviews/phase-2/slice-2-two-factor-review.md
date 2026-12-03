# Phase 2 · Slice 2 — Two-factor authentication and the error envelope

**Review type:** LIMITED-INDEPENDENCE (fresh-context second pass over the diff,
the tests and their real output; no separate reviewing agent is available in
this environment — see `AGENTS.md` P4)
**Branch:** `freebuff/ad6722a2a2d49ef56b979b97`
**Date:** 2026-12-03
**Decision:** **PASS for this slice.** The Phase 2 gate stays open.

## What was reviewed

`apps/api/prisma/migrations/0003_two_factor/`, the `two_factor_methods`,
`two_factor_challenges` and `two_factor_recovery_codes` models,
`apps/api/src/identity/two-factor/*` (TOTP wrapper, AES-GCM cipher, recovery
codes, service), `apps/api/src/identity/session/session.service.ts`,
`apps/api/src/identity/auth/*`, `apps/api/src/identity/prisma/prisma-two-factor.repositories.ts`,
`apps/api/src/common/all-exceptions.filter.ts`, `identity.module.ts`,
`app.module.ts`, the new shared schemas, and the documentation changes
(ADR-012, ADR-013, ERD, OpenAPI, `.env.example`, CI).

## Commands run and their real results

| Command                                            | Result                                                                                                                                                                             |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run format:check`                             | pass                                                                                                                                                                               |
| `npm run lint`                                     | pass, 0 warnings                                                                                                                                                                   |
| `npm run typecheck`                                | pass, all workspaces                                                                                                                                                               |
| `npm test`                                         | pass — 134 tests (API 121, worker 1, validation 12)                                                                                                                                 |
| `npm run build`                                    | pass, API + worker + both Next.js apps                                                                                                                                             |
| `prisma migrate diff` vs `0001`+`0002`+`0003`      | identical DDL apart from the handwritten `CHECK` constraints, the `citext`/`pg_trgm` extensions and the split `ADD COLUMN`                                                         |
| `scripts/secret-scan.sh`, `scripts/scope-check.sh` | pass                                                                                                                                                                               |
| Live API, no database                              | health 200; `/auth/me` 401 with `correlationId`; `/auth/login` and both 2FA endpoints 400 with field errors; `/auth/2fa/disable` 401; unhandled DB error 500 as a generic envelope |
| `POST /auth/login` with a reachable database       | **not run** — no PostgreSQL in this VM (B-2)                                                                                                                                       |

## Findings

### Medium

| ID  | Finding                                                                                                                                                                                                                                  | Disposition                                                                                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | Migration `0003` and both new repositories have not been executed against a real PostgreSQL (B-2). The DDL matches Prisma's own diff; the SQL of `registerFailure` (a CTE `UPDATE`) is unexecuted.                                       | CI applies the migrations and now asserts both new tables exist. A Prisma-level integration test belongs to the P10 test-harness work.              |
| M2  | `APP_ENCRYPTION_KEY` is deliberately absent from the repository, so TOTP enrolment answers 503 until an owner sets it. That means a freshly seeded Super Admin still cannot sign in until the key exists **and** enrolment is completed. | Intended fail-closed behaviour, recorded in ADR-012. The key is a deployment secret, not a business decision: it must be generated per environment. |

### Low

| ID  | Finding                                                                                                                                                                                                   | Disposition                                                                                                                |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| L1  | TOTP replay protection stores the last accepted step, so two API instances accepting the same code within one 30-second step can both succeed (a narrow race, bounded by the challenge being single use). | Acceptable at current scale; a `RESET`-style compare-and-set on `last_used_step` is the fix when a second instance exists. |
| L2  | Recovery codes are hashed with plain SHA-256. Entropy is 80 bits, so offline guessing is infeasible, but a peppered HMAC would remove the theoretical exposure of a stolen database.                      | Revisit together with the secret-rotation story; changing it later requires reissuing codes.                               |
| L3  | The sign-in throttle is still process-local (carried from slice 1); 2FA wrong-code attempts are limited per challenge instead.                                                                            | Per-challenge limits are the security-relevant control here; Redis arrives with P2-08.                                     |
| L4  | `disable` revokes every session, including the caller's, so the admin shell must send the user back to sign-in after a successful disable.                                                                | Documented in the OpenAPI description; verify the UI behaviour in P2-10.                                                   |
| L5  | `two_factor_challenges` grows one row per password step; expired rows are never purged yet.                                                                                                               | Purge job with the operations phase; the table is indexed on `expires_at`.                                                 |

### Verified positively

- A correct password never yields a session when a second factor is required:
  `AuthService.login` returns `SECOND_FACTOR_REQUIRED` and creates no session row.
- Challenges are purpose-bound: an enrolment ticket cannot be used at
  `/auth/2fa/login` and a login ticket cannot be used for enrolment (both 401).
- Enrolment, confirmation, login completion and disable all reject expired and
  already-consumed challenges; a wrong code increments the attempt counter and
  burns the challenge at the limit.
- The stored TOTP secret is ciphertext (`v1.iv.tag.data`) and the plaintext
  secret never appears in the database record; a tampered or foreign-key payload
  fails closed (tested).
- TOTP validation matches the RFC 6238 vectors at T=59 and T=1111111109, accepts
  ±1 step of skew, rejects stale codes, and refuses to reuse an accepted step.
- Recovery codes are 80-bit, ambiguity-free, returned once, stored as digests,
  accepted once, and accept lowercase/spaceless typing.
- Disabling is refused with `TWO_FACTOR_REQUIRED_BY_POLICY` for any role that
  requires 2FA, and requires both the password and a valid code.
- Every error now leaves as `{ code, message, correlationId, fieldErrors? }`;
  unhandled errors are generic to the client and logged with the same
  correlation ID.

## Scope check

No excluded feature was added. Two tables beyond the workplan's identity list are
required by the 2FA flow itself (`two_factor_challenges`,
`two_factor_recovery_codes`); both support a requirement that is in scope and
neither introduces suppliers, procurement, ledgers, multi-warehouse stock or
per-user permission overrides.

## Required before the Phase 2 gate

1. Apply `0001`–`0003` and seed on real PostgreSQL (CI run or a Docker host) and
   attach the log.
2. Ship P2-03, P2-06, P2-07, P2-08, P2-09, P2-10 and P2-11.
3. Re-run this review against the final Phase 2 diff.
