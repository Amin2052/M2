# Threat model

Target: OWASP ASVS Level 2 verification and OWASP Top 10 as a checklist. This is a working model, reviewed at Phase 10.

## Assets

1. Customer personal data: phone numbers, names, delivery addresses, order history, inquiry content, return photos (which may expose location).
2. Staff accounts and permissions, including refund and settings authority.
3. Payment integrity: amounts, currencies, transaction references, refunds.
4. Inventory integrity: stock levels, reservations, movements.
5. Provider credentials: payment, courier, SMS, email, object storage.
6. Content integrity: prices, product copy, policies, banners.

## Trust boundaries

- Browser → CDN/edge → storefront or admin → API. Nothing from the browser is trusted; prices, stock, permissions, totals and statuses are recomputed or read server-side.
- API → PostgreSQL/Redis (trusted internal network, least-privilege roles).
- API ↔ payment and courier providers (untrusted input, authenticated and verified).
- Worker → providers (outbound only, credentials from the environment).
- Staff → admin app (authenticated, role-scoped, 2FA for privileged roles).

## Threat inventory

| #   | Threat                                                                   | Control                                                                                                                                                                      |
| --- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Order or wishlist enumeration by guessing order numbers or phone numbers | Non-sequential order numbers; OTP required; identical responses whether or not the record exists; composite throttling                                                       |
| T2  | OTP brute force or SMS-cost abuse                                        | Expiry, attempt limits, throttling by phone + device + IP, daily cost cap with alerting, anti-automation on public forms                                                     |
| T3  | Overselling under concurrency                                            | Single conditional UPDATE or ordered row locks; CHECK constraint; N-parallel concurrency test with one unit of stock                                                         |
| T4  | Duplicate order or charge on double submit or retry                      | Idempotency keys table scoped to the operation with a stored response; one active payment attempt per order                                                                  |
| T5  | Forged payment success (redirect or callback spoofing)                   | Server-to-server verification against reference, amount and currency; callbacks are hints only; signed webhook validation; replay protection with unique provider event keys |
| T6  | Refund above captured amount, or double refund                           | Row lock on the payment, sum of prior refunds, unique idempotency key per refund                                                                                             |
| T7  | Privilege escalation or IDOR on staff endpoints                          | Deny-by-default guards, permission checks in services, role tests for every endpoint, one role per employee, no client-supplied role values                                  |
| T8  | IDOR on customer flows (order, return, inquiry, wishlist)                | OTP-verified scoped session cookie; ownership derived from the verified phone, never from a request parameter                                                                |
| T9  | Credential stuffing against staff login                                  | Argon2id, rate limiting, generic error messages, login history, mandatory 2FA for privileged roles, no account enumeration                                                   |
| T10 | Session theft or fixation                                                | HttpOnly, Secure, SameSite cookies; rotation on login and privilege change; revocation and logout-everywhere; short verified-session lifetime                                |
| T11 | Malicious uploads (review/return images, product media)                  | Content-type validation by magic bytes, dimension/size limits, re-encode, EXIF/GPS stripping, SVG refused for customer uploads, storage outside executable paths             |
| T12 | XSS through product copy, reviews, inquiries or CMS                      | Server-side sanitisation, output encoding, restrictive CSP, no raw HTML from customers                                                                                       |
| T13 | CSRF on state-changing requests                                          | SameSite cookies, origin checks, CSRF tokens for cookie-authenticated admin actions, explicit CORS allow-list                                                                |
| T14 | SSRF through provider URLs, image fetching or webhooks                   | Allow-listed outbound hosts, no user-supplied URLs fetched server-side                                                                                                       |
| T15 | SQL injection                                                            | Parameterized queries; raw SQL only for reviewed migrations and locking statements                                                                                           |
| T16 | Mass assignment of price, stock, role or status                          | Explicit DTO allow-lists validated by Zod; server-owned fields rejected                                                                                                      |
| T17 | Secrets leaked in logs, bundles or the repository                        | Environment injection, redaction of OTP/tokens/personal data, secret scanning in CI and pre-commit, no secrets in client bundles                                             |
| T18 | Lost notifications or inconsistent records after partial failure         | Transactional outbox with relay, retries and dead letters; delivery records                                                                                                  |
| T19 | Webhook replay or out-of-order delivery                                  | Unique provider event key, idempotent processing, state machine rejects illegal transitions, delayed events reconciled                                                       |
| T20 | Supply-chain compromise (dependency, action, scanner)                    | Frozen lockfile, disabled install scripts, SHA-pinned actions, cooldown on new versions, dependency audit, SBOM                                                              |
| T21 | Insider misuse of refunds, exports or data                               | RBAC, two-person check above a refund threshold, audit log, export permissions                                                                                               |
| T22 | Backup that cannot be restored                                           | Restore drills, encrypted off-site copy, documented RPO/RTO                                                                                                                  |
| T23 | Legal non-compliance (privacy, consumer, invoice)                        | Owner/lawyer review, configurable policy texts, retention rules, consent records                                                                                             |

## PCI scope statement

No card data enters this system. Payments use gateway-hosted pages or redirects; the application stores only provider references, amounts, currencies and statuses. The admin UI never displays provider secrets.

## Logging and privacy

Logs include correlation IDs, route, status and latency. They never include OTPs, passwords, session cookies, provider secrets, card data or unnecessary personal data. Customer identifiers in logs are masked where feasible.

## Residual risks to track

- Managed hosting region and cross-border transfer position pending legal confirmation (D-7).
- Provider sandbox quality — mock-tier verification only until credentials exist (D-13, D-16).
- Bangla search relevance depends on the Phase 3 spike.
