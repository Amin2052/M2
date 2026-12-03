# Security policy

## Reporting

Security issues must be reported privately to the repository owner. Do not open a public issue containing exploit details, personal data or credentials. Include reproduction steps, affected endpoints and observed impact.

## Scope

This repository contains a customer storefront, a staff admin panel, an API and a worker. The security target is OWASP ASVS Level 2, verified progressively; it is a target, not a certification.

## Non-negotiable controls

- Authorization is enforced in the backend on every protected operation; the UI only hides what the user cannot use.
- Staff authentication is separate from customer flows; Argon2id password hashing; HttpOnly, SameSite cookies; session rotation on login and privilege change; rate limiting on login, reset, OTP and lookup endpoints; no account enumeration.
- Two-factor authentication is mandatory for Super Admin and any role with refund, settings or staff-management permissions.
- OTP throttling is combined by phone, device and IP, with expiry, attempt limits and a daily SMS cost cap.
- Payment success requires server-to-server verification of reference, amount and currency. Callbacks and redirects are hints. One active payment attempt per order.
- Stock reservations are atomic; overselling must be impossible; refunds never exceed the captured amount.
- Customer data is disclosed only after OTP verification of the phone on the order; lookups reveal nothing about whether a phone or order exists.
- Uploads are validated by content, re-encoded, stripped of EXIF/GPS metadata, SVG is refused for user uploads and files are stored outside executable paths.
- Secrets live in environment injection or a secret manager. No credential is committed, logged, put in a client bundle, screenshot or test fixture, and provider credentials are never stored in the database or shown in the admin UI.
- Audit events are append-only; the application role cannot update or delete them.

## Supply chain

Lockfile-based frozen installs, install scripts disabled unless allow-listed, third-party GitHub Actions pinned to full commit SHAs, least-privilege workflow permissions, secret scanning and dependency review before release.

## Out of scope

Payment card data must never reach this application: only gateway-hosted pages or redirects are allowed. The repository must never contain production data, dumps or customer records.

## Known accepted risk

See `DECISIONS.md` — a development-time ReDoS advisory in Prisma's CLI dependency chain, accepted until Prisma 7.x updates it.
