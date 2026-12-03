# PROGRESS

**Updated:** 2026-12-03
**Current phase:** Phase 2 — authentication, admin access, core infrastructure (slices 1–2 complete)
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

| Command                                              | Result                                                                                                       |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run format:check`                               | pass                                                                                                         |
| `npm run lint`                                       | pass, 0 warnings                                                                                             |
| `npm run typecheck`                                  | pass, all workspaces (Prisma client regenerated first)                                                       |
| `npm test`                                           | pass, 134 tests (API 121, worker 1, validation 12)                                                           |
| `npm run build`                                      | pass, API + worker tsc, storefront and admin Next builds                                                     |
| `prisma validate`                                    | pass                                                                                                         |
| `prisma migrate diff` vs `0001`–`0003` DDL           | identical apart from handwritten `CHECK` constraints, extensions and the split `ADD COLUMN`                  |
| `scripts/secret-scan.sh`, `scripts/scope-check.sh`   | pass                                                                                                         |
| Live API without a database                          | health 200; `/auth/me` 401 with `correlationId`; login and both 2FA endpoints 400 with field errors; `/auth/2fa/disable` 401; unhandled error 500 as a generic envelope |
| RFC 6238 TOTP vectors                                | pass (T=59 and T=1111111109), plus skew, stale-code and replay cases                                          |

Not verified locally: applying migrations and running the seed against a real
PostgreSQL, and therefore every flow that touches the database end to end —
there is no PostgreSQL, Docker or root access in this VM (B-2). CI applies the
migrations, seeds, and asserts the identity and 2FA tables exist.

## Exact next action

Continue Phase 2 with **P2-06 (audit service and append-only `audit_events`)**,
then P2-03 (password reset).

1. `0004_audit` migration with `audit_events` (who, what, when, IP/session,
   old/new values) and a grant model where the application role cannot update or
   delete.
2. Emit from sign-in success/failure, lockout, 2FA enrol/confirm/disable, session
   revocation and role/permission changes.
3. Then P2-03 (reset tokens), P2-07 (settings), P2-08/P2-09 (notifications and
   Redis throttling), P2-10 (admin shell with the challenge flow), P2-11 (locale).

## Context for the next session

Read `AGENTS.md`, `WORKPLAN.md` sections 5.1 and 9.1–9.5, `DECISIONS.md`
(ADR-009…013), `TASKS.md`, this file, `git log`, and both
`reviews/phase-2/` reports before changing code. `WORKPLAN.md` is a condensed
restatement until the verbatim `CM2.md` is committed (B-1).
