# Order lifecycle

Fulfilment state only. Payment, shipment, return and refund are separate machines; the order exposes derived `payment_status`, `return_status` and `refund_status`.

```text
AWAITING_PAYMENT ──verify──▶ PLACED ──▶ CONFIRMED ──▶ PROCESSING ──▶ PACKED ──▶ SHIPPED ──▶ DELIVERED
        │                      │            │              │             │            │
        │ payment failed       │ cancel     │ cancel       │ cancel      │ cancel     │ delivery failed
        ▼                      ▼            ▼              ▼             ▼            ▼
    CANCELLED              CANCELLED    CANCELLED      CANCELLED     CANCELLED  DELIVERY_FAILED
                                                                                      │
                                                       re-attempt ──▶ SHIPPED ◀───────┤
                                                       goods received + restock ───▶ CANCELLED
```

COD orders start at `PLACED` when the customer accepts COD. Prepaid orders start at `AWAITING_PAYMENT` and reach `PLACED` only after verified payment.

## Transition matrix

| From               | To                 | Actor                      | Guard                                                     | Side effects                                                                                                |
| ------------------ | ------------------ | -------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| —                  | `AWAITING_PAYMENT` | system                     | prepaid checkout committed                                | order + items + snapshots created; stock reserved; payment attempt `INITIATED`                              |
| —                  | `PLACED`           | system                     | COD accepted and within COD policy                        | stock reserved; payment summary `COD_PENDING`                                                               |
| `AWAITING_PAYMENT` | `PLACED`           | system                     | provider verification matched reference, amount, currency | payment attempt `SUCCEEDED`; payment summary `PAID`; transactional notification                             |
| `AWAITING_PAYMENT` | `CANCELLED`        | system                     | attempt `FAILED`/`EXPIRED`, or reservation expired        | release reservation; payment summary follows attempt                                                        |
| `PLACED`           | `CONFIRMED`        | staff/system               | —                                                         | audit event; notification                                                                                   |
| `CONFIRMED`        | `PROCESSING`       | staff                      | —                                                         | —                                                                                                           |
| `PROCESSING`       | `PACKED`           | staff                      | —                                                         | —                                                                                                           |
| `PACKED`           | `CANCELLED`        | staff                      | D-3 rules                                                 | release reservation; audit with reason                                                                      |
| `PACKED`           | `SHIPPED`          | staff/system               | shipment exists and is `PICKED_UP` or later               | convert reservation to sale (`on_hand` −= qty, `reserved` −= qty); movement `SALE`; COD stays `COD_PENDING` |
| `SHIPPED`          | `DELIVERED`        | courier webhook (verified) | shipment `DELIVERED`                                      | COD `COD_COLLECTED` on courier cash report or authorised admin marking                                      |
| `SHIPPED`          | `DELIVERY_FAILED`  | courier webhook (verified) | shipment `DELIVERY_FAILED`                                | goods returning; no stock change yet; notification                                                          |
| `DELIVERY_FAILED`  | `SHIPPED`          | staff                      | re-attempt shipment created                               | —                                                                                                           |
| `DELIVERY_FAILED`  | `CANCELLED`        | staff                      | goods received, disposition recorded                      | restock only for sellable goods (`RETURN_RESTOCK` movement)                                                 |
| `DELIVERED`        | `CANCELLED`        | —                          | not permitted                                             | use returns/refunds instead                                                                                 |
| any pre-shipment   | `CANCELLED`        | staff (D-3)                | reason captured                                           | release reservation; notification; audit                                                                    |

Illegal transitions are rejected by the service layer with a machine-readable error code, never silently corrected.

## Customer-facing timeline

The tracking page shows only verified events, each with a timestamp and a "last updated" time. It never fabricates progress or promises live location data the courier does not supply.

## Order documents

Confirmation, receipt, invoice and credit note are stored as immutable snapshots (`order_documents`) so a later settings or tax change cannot rewrite history. A replacement for a returned item is a staff-created manual order linked to the return — there is no exchange engine.
