# Payment lifecycle

## Attempt states

```text
INITIATED ──▶ PENDING ──verify ok──▶ SUCCEEDED
    │            │
    │            ├──verify fail────▶ FAILED
    │            ├──expire─────────▶ EXPIRED
    │            └──mismatch───────▶ REQUIRES_RECONCILIATION
    └──cancelled──────────────────▶ CANCELLED
```

## Order payment summary

`UNPAID`, `PAID`, `COD_PENDING`, `COD_COLLECTED`, `PARTIALLY_REFUNDED`, `REFUNDED`, `REQUIRES_RECONCILIATION` — derived from attempts, transactions and refunds, never edited directly.

## Verify-first protocol

1. The customer returns from the gateway or the provider calls the callback URL.
2. The API treats this as a **hint** and calls the provider's server-to-server query/validation API.
3. Verification must match the order reference, exact amount and currency.
4. Only then does the attempt become `SUCCEEDED` and the order `PLACED`.
5. A mismatch moves the attempt to `REQUIRES_RECONCILIATION`; it never becomes `SUCCEEDED`.
6. The result is written with the provider transaction ID under `UNIQUE (provider, provider_transaction_id)`.

A timeout is not proof of failure. While an attempt is `PENDING` or `REQUIRES_RECONCILIATION`, no new attempt may be created (partial unique index enforces this) and the checkout UI keeps the customer on the payment step with their data intact.

## Callback and webhook processing

- Validate the signature or authenticated channel; reject unsigned callbacks in production.
- Store every callback in `provider_callback_events` keyed by the provider event key so replays are no-ops.
- Process idempotently inside a transaction; write the outcome and the outbox event together.
- Handle delayed and out-of-order events: an older event must not move a terminal attempt backwards.
- Retry provider calls with bounded backoff and dead-letter after exhaustion.

## Scheduled reconciliation

A worker job polls providers for attempts in `PENDING` and re-checks `REQUIRES_RECONCILIATION` entries, then surfaces a reconciliation list for staff: amount mismatches, currency mismatches, unknown references, late payments and duplicate provider references.

## Late payment after reservation expiry

If payment is verified after the reservation expired:

1. Try to re-reserve the stock atomically.
2. If the stock is available, proceed as paid and notify.
3. If not, move to `REQUIRES_RECONCILIATION` and offer the admin a refund action. Never silently keep the money and drop the order.

## Refunds

- Requested against a captured payment; amount derives from `order_item_adjustments` and prior refunds.
- Computed under a row lock on the payment; sum of refunds can never exceed the captured amount.
- Each refund carries a unique idempotency key; refund events are append-only.
- COD refunds are typically manual payouts: `MANUAL_PENDING` until an authorised staff member records `MANUAL_PAID` with a reference (D-5).
- A due-date is tracked per refund for consumer-law timelines (D-4/D-8).

## Adapter contract

`initiate`, `verify`, `refund`, `refundStatus`, `parseCallback`. Normalise provider statuses, store provider IDs, redact diagnostics, support sandbox mode, and fail safely when the provider is down: disable that method and keep COD available if enabled.

Verification tier targets: **T1 MOCK/CONTRACT-VERIFIED** now (fixtures plus failure, timeout, replay and out-of-order cases); T2 requires owner-supplied sandbox credentials.
