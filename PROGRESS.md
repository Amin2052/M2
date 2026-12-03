# PROGRESS

**Updated:** 2026-12-03
**Current phase:** Phase 2 — authentication, admin access, core infrastructure (slice 3 written, not yet run)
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

## Phase 2, slice 3 — WRITTEN, NOT VERIFIED (P2-03, P2-06, P2-07, P2-09, P2-10; P2-08 and P2-11 partial)

The owner asked for the remaining code to be written without running the build or the
test suite this round, so **none of the following has been compiled, tested or executed**.
It is source and migrations only. Read `reviews/phase-2/slice-3-review.md` for the findings
that must be cleared before the gate.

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
- **Notifications and OTP (P2-08, partial).** `outbox_events` is written by the API and
  relayed by the worker. `otp_challenges` stores Argon2id digests, throttles per phone and
  IP, and enforces a global daily SMS cap. No HTTP OTP route is exposed yet; the service is
  for checkout, wishlist and returns. **Still open:** replacing the process-local sign-in
  throttle with Redis.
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
- **Migrations `0004`–`0006`** were written by hand and have **not** been diffed against
  `prisma migrate diff` this round.
