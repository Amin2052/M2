# Phase 2, slice 3 — review

**Date:** 2026-12-03
**Scope:** P2-03 password reset, P2-06 audit, P2-07 settings, P2-08 notification/OTP
foundation (partial), P2-09 worker processors, P2-10 admin shell, P2-11 locale
**Independence:** LIMITED-INDEPENDENCE

No separate reviewer was available in this environment, so this review is written by
the agent that wrote the code. It is a self-review, not an independent one: treat the
verdicts below as claims to be re-tested, not as assurance.

**Verification status:** the owner instructed that code be written without running the
build or the test suite this round. Therefore `format:check`, `lint`, `typecheck`,
`test`, `build`, the migration diff and the runtime HTTP checks were **not** run against
this slice. Everything below is design inspection of the source, not observed
behaviour. This document must not be read as "verified".

## What was added

| Area           | Files                                                                                       | Notes                                                     |
| -------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Audit          | `api/src/audit/*`, `migrations/0004_audit`                                                  | Append-only trigger, redaction, keyset list, `audit.view` |
| Outbox         | `migrations/0005_outbox`, `api/src/notifications/*`                                         | Written with the change; relayed by the worker            |
| Password reset | `identity/password-reset/*`, `POST /auth/password-reset/{request,confirm}`                  | No enumeration; single live link; sessions revoked        |
| Settings       | `api/src/settings/*`, `GET                                                                  | PATCH /settings`                                          | Typed registry, per-key validation, audit before/after |
| OTP            | `api/src/otp/*`, `migrations/0006_otp`                                                      | Argon2id-hashed codes, per-phone/IP throttle, daily cap   |
| Worker         | `worker/src/{config,outbox.repository,senders,notification.processor,outbox.relay,main}.ts` | BullMQ + ledger retries + dead letters                    |
| Admin          | `admin/app/**`, `admin/lib/*`, `admin/components/ui.tsx`                                    | Login, 2FA challenge, enrolment, reset, settings, audit   |
| Locale         | `contracts/src/locale.ts`, `contracts/src/notifications.ts`                                 | BDT formatting, Bangla digits, phone normalisation        |

## Findings

**H1 — CLOSED 2026-12-04.** Replaced by a Redis-backed sliding window
(`common/rate-limit/`) used by sign-in, password reset and OTP issuance, with a
process-local fallback when `REDIS_URL` is unset or Redis errors. Four new tests
cover the local window, the script arguments, the blocked reply and the fallback.
The original finding is kept below for the record.

**H1 (must fix before the Phase 2 gate) — `P2-08` is only partly done.**
The sign-in throttle is still process-local (`LoginThrottle` in `auth.service.ts`). With
more than one API instance the per-identifier limit multiplies by the instance count.
Redis-backed limiting, and the `REDIS_URL` wiring on the API side, remain.

**H2 (must fix before the gate) — the reset link is sent but no mail transport exists.**
`LogSender` is the only sender, and it refuses to run in production. That is
deliberate (a silent no-op would hide a broken reset), but it means password reset is not
usable until the owner supplies an email provider. It is recorded in `OWNER_ACTIONS.md`.

**H3 (medium) — outbox payloads contain one-time codes and reset links in clear.**
Mitigated by clearing the payload on `PROCESSED` and by the short lifetime of a code, but
the row exists in clear until delivery. Encrypting the payload under `APP_ENCRYPTION_KEY`
would close it; the worker would need that key. Not done.

**H4 (medium) — expired `otp_challenges` and `password_reset_tokens` are never purged.**
Both have indexes on `expires_at` for a purge job. Add it with the Phase 10 retention
work, or sooner if volume justifies it.

**H5 (medium) — 2FA enrolment has no QR code.**
The setup key and the `otpauth://` URL are shown, which is usable, but a QR image is the
expected affordance. Adding an encoder is a new dependency; not taken unilaterally.

**H6 (low) — recovery codes are hashed with SHA-256.**
Carried over from slice 2. 80 bits of entropy makes offline recovery impractical, so this
is accepted, but it is a deliberate asymmetry with passwords and OTP codes (Argon2id).

**H7 (low) — the admin panel is English-only.**
`bn` formatting exists in `@bd/contracts`; the panel UI strings are not translated. The
storefront locale work (P2-11, per-locale slugs) is not started because the storefront has
no catalog yet.

## Scope check (workplan 1.1)

No customer accounts, no suppliers, no warehouses, no ledger, no approval engine, no
comparison feature. `audit_events`, `outbox_events` and `otp_challenges` are the three
tables this slice adds; all are named in the workplan.

## Recommendation

Do not close the Phase 2 gate until H1 and H2 are resolved, and until the full check suite
plus the migration diff have actually been run.
