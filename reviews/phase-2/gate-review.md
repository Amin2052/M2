# Phase 2 gate review — authentication, admin access, core infrastructure

**Commits reviewed:** `1d1ea09`, `df7f2eb`, `9dd67c3` (slice 1) · `d982ef0`, `faa4928` (slice 2) ·
`184ccc2` (slice 3) · `56f4463` (Redis rate limiting, suite fixes)
**Branch:** `freebuff/ad6722a2a2d49ef56b979b97`
**Date:** 2026-12-04
**Independence:** `LIMITED-INDEPENDENCE` — the same agent implemented Phase 2 and wrote this
gate pass from a fresh read of the committed diff and fresh command output. No separate
reviewer capability exists in this environment (`AGENTS.md` P4). The verdict below rests on
the deterministic scripts and the evidence log, not on the implementer's summary.
**Evidence log:** `reviews/phase-2/verify-20261204T034142Z.log` (raw output of every check).

## Scope covered by this gate

| Task  | Deliverable                                                                                                                                       | Status            |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| P2-01 | `0002_identity` + identity tables                                                                                                                 | DONE              |
| P2-00 | Permission catalogue and six system roles, seeded idempotently                                                                                    | DONE              |
| P2-02 | Staff sign-in, opaque sessions, revocation, login history, lockout with fresh allowance after expiry                                              | DONE              |
| P2-04 | Deny-by-default `AuthGuard` + `PermissionsGuard`, permission policy                                                                               | DONE              |
| P2-05 | Mandatory TOTP 2FA for privileged roles, recovery codes, replay protection                                                                        | DONE              |
| P2-12 | `AllExceptionsFilter` → documented `ApiErrorBody` with `correlationId`                                                                            | DONE              |
| P2-03 | Password reset, hashed single-use tokens, session revocation                                                                                      | DONE (unit-level) |
| P2-06 | Append-only `audit_events` (trigger-enforced), redaction, `GET /audit-events`                                                                     | DONE (unit-level) |
| P2-07 | Typed settings registry, `GET`/`PATCH /settings`, before/after audit                                                                              | DONE (unit-level) |
| P2-08 | Outbox, notification log sender, OTP service, Redis sliding-window limiting for sign-in/reset/OTP                                                 | DONE (unit-level) |
| P2-09 | Worker relay + BullMQ processor, exponential backoff, dead letters, stale-lock recovery                                                           | DONE (unit-level) |
| P2-10 | Admin shell: sign-in, 2FA challenge and enrolment, reset, settings, audit table                                                                   | DONE (unit-level) |
| P2-11 | Locale infrastructure (`en`/`bn`, BDT from poisha, Bangla digits, `+880` normalisation, `Asia/Dhaka` dates); per-locale storefront slugs deferred | PARTIAL (carried) |

`unit-level` means the code paths and their tests pass, but the PostgreSQL-backed flow has
not been executed in this VM (B-2). It is not a claim of T2 verification.

## Commands run and their actual results

All run on 2026-12-04 from the repository root, Node 24.22.1 / npm 11.19.1.

| Command                                                                                      | Result                                                                                               |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `scripts/verify-phase.sh 2` (format, lint, typecheck, test, build, secret scan, scope check) | `PHASE 2 GATE: PASSED` — 7/7 checks, 0 failures (`reviews/phase-2/verify-20261204T034142Z.log`)      |
| `npm run format:check`                                                                       | pass                                                                                                 |
| `npm run lint`                                                                               | pass, 0 errors, 0 warnings                                                                           |
| `npm run typecheck`                                                                          | pass, all 7 workspaces (Prisma client regenerated first)                                             |
| `npm test`                                                                                   | pass — API 139 tests in 14 files, worker 6 in 2 files, `@bd/validation` 12 in 1 file = **157 tests** |
| `npm run build`                                                                              | pass — API + worker `tsc`, storefront and admin Next production builds                               |
| `prisma validate`                                                                            | `The schema at prisma/schema.prisma is valid`                                                        |
| `prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script`                 | 14 `CREATE TABLE`, 29 indexes, 8 `CREATE TYPE`                                                       |
| Table/enum names in that diff vs `0001`–`0006` concatenated                                  | empty diff on both lists — no missing or extra table or enum                                         |
| `scripts/secret-scan.sh`                                                                     | pass                                                                                                 |
| `scripts/scope-check.sh`                                                                     | pass                                                                                                 |

Defects the suite caught and that were fixed before this gate (commit `56f4463`): two admin
type errors (`/auth/me` has no `sessionId`; the login outcome has no discriminator field), a
wrong 4+7 digit grouping in `formatBdPhone` (now 5+6), a `maskPhone` test that miscounted the
hidden digits, and a Redis reply read as an array instead of a scalar.

## Findings

### High

**H1 — CLOSED.** The sign-in throttle was process-local, so N API instances multiplied every
limit by N. Replaced by `common/rate-limit/`: one Redis Lua sliding window shared by sign-in,
password reset and OTP issuance, with a documented process-local fallback. Four new tests
cover the local window, the exact script arguments, the blocked reply and the fallback path.
Recorded as ADR-018. The Lua script itself has never run against a real Redis server (B-2);
its call contract is covered by a fake `eval` client.

**H2 — CLOSED BY DECISION (owner-configured dependency, not an implementation gap).** The
password-reset link is delivered by `LogSender`, which refuses to run in production, so reset
is not usable until the owner supplies an email provider. This cannot be implemented inside
the repository without inventing a provider account (`AGENTS.md` P9). The adapter port, the
outbox topic, the templates and the failure mode are complete; what remains is configuration
plus credentials. Decision recorded as ADR-019: the gate closes with the item carried in
`OWNER_ACTIONS.md`, in the same way as the payment and courier adapters (T1). It must be
closed before any production launch, not before Phase 3 begins.

### Medium (carried, not blocking)

- **H3 — outbox payloads hold one-time codes and reset links in clear** until delivery, when
  the payload is cleared. Encryption under `APP_ENCRYPTION_KEY` is the fix; the worker would
  need the key. Scheduled with the Phase 10 hardening pass.
- **H4 — no purge job for expired `otp_challenges` / `password_reset_tokens` /
  `two_factor_challenges`.** All three are indexed on `expires_at`. Scheduled with the Phase
  10 retention work.
- **H5 — 2FA enrolment shows the setup key and the `otpauth://` URL but no QR image.** Usable
  as-is; a QR encoder is a new dependency and was not added unilaterally.

### Low (accepted)

- **H6 — recovery codes use SHA-256, not Argon2id.** 80 bits of entropy makes an offline
  attack impractical; the asymmetry with passwords and OTP codes is deliberate and documented.
- **H7 — the admin panel is English-only.** `bn` formatting lives in `@bd/contracts`; the
  admin UI strings are untranslated. The storefront must be bilingual (P11); the admin panel
  is a staff tool. Revisit in Phase 9 with the content work.

## Scope check (workplan §1.1)

Phase 2 adds exactly the tables the workplan names: `employees`, `roles`, `permissions`,
`role_permissions`, `sessions`, `password_reset_tokens`, `two_factor_methods`,
`two_factor_challenges`, `two_factor_recovery_codes`, `login_attempts`, `audit_events`,
`outbox_events`, `otp_challenges`. No customer accounts, no supplier/procurement concept, no
warehouse, no costing or ledger, no approval engine, no per-user permission override.
`scope-check.sh` passes. No route is anonymous except `/health`; every other controller
declares its permissions and the guards are registered `APP_GUARD`, deny by default.

## Carried into later phases

1. **P2-11 per-locale storefront slugs** depend on the catalog and are the first task of
   Phase 3 (`P3-03`). This is a sequencing dependency, not a defect.
2. **H2** must be closed before launch: the owner provides an SMTP/API mail provider; the
   adapter and templates are already in place (`OWNER_ACTIONS.md` §1).
3. **H3–H5** stay on the Phase 10 hardening backlog with the items above.
4. **B-2** (no PostgreSQL, Docker or Redis in the agent VM) still limits every database-backed
   claim to T1. CI's `migrations` job is the only place the migrations have been applied.

## Decision

**PASS for the Phase 2 gate.** Every objective check that can run in this environment passes,
no critical or high finding remains open, the scope boundary is intact, and the tracking files
carry the outstanding owner and hardening items. Verification ceiling: **T1
(mock/contract-verified)**; the database, Redis and mail paths are unverified in this VM and
must be exercised in CI or a sandbox before any launch claim. Phase 3 (catalog) starts
immediately.
