# Returns and refunds

## Customer flow

1. Customer enters order number and verifies the phone by OTP.
2. Selects eligible items and quantities, a reason and optional photos.
3. Submits and receives a return reference.
4. Staff approve or reject with a reason.
5. Pickup or drop-off is arranged where applicable.
6. Staff record receipt and inspection (`sellable` / `not sellable`).
7. Refund or replacement is decided. A replacement is a staff-created manual order linked to the return — no exchange engine.
8. Refund runs through the provider adapter, or is recorded as a manual payout where policy permits.
9. The customer is notified at every status change.

Eligibility windows, exclusions and who pays return shipping are configuration (D-4, pending business/legal input). The system ships with conservative defaults disabled until configured.

## Return states

```text
REQUESTED ──approve──▶ APPROVED ──receive──▶ RECEIVED ──inspect──▶ INSPECTED ──▶ CLOSED
    │                       │
    └──reject──▶ REJECTED   └──cancel──▶ CANCELLED
```

| From                   | To          | Actor             | Guard                                                          | Side effects                                   |
| ---------------------- | ----------- | ----------------- | -------------------------------------------------------------- | ---------------------------------------------- |
| —                      | `REQUESTED` | customer          | OTP-verified session; item belongs to the order; within window | notification; reference issued                 |
| `REQUESTED`            | `APPROVED`  | staff             | —                                                              | pickup/drop-off instructions; notification     |
| `REQUESTED`            | `REJECTED`  | staff             | reason required                                                | notification                                   |
| `APPROVED`             | `RECEIVED`  | staff             | goods received                                                 | —                                              |
| `RECEIVED`             | `INSPECTED` | staff             | disposition recorded per item                                  | restock only sellable items (`RETURN_RESTOCK`) |
| `INSPECTED`            | `CLOSED`    | staff             | refund settled or replacement linked                           | notification; credit note                      |
| `REQUESTED`/`APPROVED` | `CANCELLED` | customer or staff | reason                                                         | —                                              |

## Refund calculation

```text
line_refundable = order_item.price
                − order_item_adjustments.line_discount
                − order_item_adjustments.tax_share (if tax not refundable)
                + order_item_adjustments.shipping_share (only on full returns)
                − prior_refunds_for_line
```

Rules:

- Partial item and quantity returns are supported.
- Total refunds for a payment can never exceed the captured amount; computed under a row lock.
- Every refund has a unique idempotency key and immutable events.
- Refund amount and method are shown to staff before confirmation; destructive actions require explicit confirmation.
- A due date is tracked per refund for consumer-law timelines.
- Restock and refund are independent decisions: an item can be refunded without restocking (not sellable) and vice versa only with an audit reason.

## Refund states

`REQUESTED → SUBMITTED → SUCCEEDED` or `FAILED`, with manual paths `MANUAL_PENDING → MANUAL_PAID`. COD refunds are manual by default; beneficiary verification and a two-person check above a configurable threshold are required (D-5).

## Documents

Credit notes are immutable snapshots in `order_documents`, unaffected by later settings or tax changes. Document wording must be reviewed against local invoice requirements (D-8).
