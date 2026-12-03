# Glossary

- **Available:** `on_hand − reserved` for a variant.
- **Reservation:** temporary hold of stock for an order, released on failure, cancellation or expiry.
- **Variant:** the purchasable SKU-level unit of a product (for example a size and colour combination), with its own price, stock and media.
- **Idempotency:** repeating an operation does not duplicate its business effect.
- **Idempotency key:** client- or server-supplied key stored with the request hash and response, scoped to an operation.
- **Outbox:** persisting an event in the same transaction as the business change, then relaying it to the queue.
- **Verify-first:** treating a payment as successful only after server-to-server confirmation with the provider.
- **Provider adapter:** internal interface hiding provider-specific APIs for payments, couriers, SMS and email.
- **RBAC:** role-based access control; one role per employee, permissions per role, enforced server-side.
- **Transactional notification:** message needed to complete or inform about a transaction, distinct from marketing.
- **Verified session:** short-lived, HttpOnly cookie session established by phone OTP that scopes access to a specific order, return, inquiry or wishlist.
- **Significant edit:** product change to price, title/description, variant set or media that requires review while the published version stays live.
- **COD:** cash on delivery.
- **UAT:** user acceptance testing.
- **Webhook:** provider-initiated HTTP event.
- **RPO / RTO:** acceptable data loss / acceptable restore time.
- **T1/T2/T3:** verification tiers — mock/contract, provider sandbox, production-like.
- **BDT:** Bangladeshi taka, the base and charge currency. Poisha is the minor unit.
