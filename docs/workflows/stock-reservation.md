# Stock reservation

Single stock pool per variant (D-2). `available = on_hand − reserved`.

## Policy (D-1 provisional)

| Event                                       | Effect                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------- |
| Order created (prepaid or COD)              | reserve (`reserved += qty`) in the same transaction as the order and payment attempt  |
| Prepaid reservation TTL                     | 20 minutes, configuration-driven; held while payment is `PENDING` or uncertain        |
| Payment failed / expired                    | order `CANCELLED`; release reservation                                                |
| Late verified payment                       | attempt re-reserve; if unavailable → `REQUIRES_RECONCILIATION` with refund offer      |
| COD order                                   | reservation holds until shipment, cancellation or delivery failure                    |
| Shipment                                    | convert reservation to sale: `on_hand -= qty`, `reserved -= qty`, movement `SALE`     |
| Cancellation before shipment                | release reservation, movement `CANCEL_RESTOCK` only if goods were physically returned |
| Approved return after inspection (sellable) | `on_hand += qty`, movement `RETURN_RESTOCK`                                           |
| Admin adjustment                            | `on_hand` change with reason, employee, reference; movement `ADMIN_ADJUSTMENT`        |
| Initial data load                           | movement `INITIAL_IMPORT`                                                             |

A cart never reserves stock. Reservations are revalidated at checkout submission.

## Atomicity

Reserve with one statement and treat zero rows affected as unavailable:

```sql
UPDATE stock_levels
   SET reserved = reserved + $2, updated_at = now()
 WHERE variant_id = $1
   AND on_hand - reserved >= $2
RETURNING on_hand, reserved;
```

Multi-variant carts acquire rows in ascending `variant_id` order. A transaction that cannot reserve every line rolls back entirely — no partial orders.

Constraints: `CHECK (on_hand >= 0 AND reserved >= 0 AND reserved <= on_hand)`; `UNIQUE (order_item_id)` on active reservations.

Admin adjustments and CSV imports that would push `on_hand` below `reserved` are rejected in the same transaction with a clear error, so the CHECK constraint never reaches the customer as a raw 500.

## Expiry and reconciliation jobs

- **Expiry:** every minute, release reservations past `expires_at` whose payment is not pending, cancel their orders with reason `payment_expired`, and enqueue notifications.
- **Ledger check:** nightly, compare `stock_levels` with the sum of `stock_movements` and open reservations; alert on any mismatch and write an audit event.
- **Low stock:** alert when `available <= low_stock_threshold`; restock notifications are sent only when `available` transitions from zero to positive.

## Concurrency test requirements (Phase 4 gate)

1. N parallel requests for 1 unit → exactly one reservation succeeds.
2. Two carts containing variants A and B in opposite order → no deadlock, one consistent outcome.
3. Concurrent admin adjustment and reservation → invariant holds or the loser receives a clean error.
4. Reservation expiry racing a shipment → the stock ends in exactly one valid state.
5. Refund/return restock racing a sale → `on_hand` and movements reconcile.

Tests run against real PostgreSQL, never SQLite or mocks.
