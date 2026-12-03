# Payment providers

Status: **not selected** (D-13). No integration exists. The default adapter is `mock` (log/sandbox-shaped fake) and the verification tier is **T0 UNVERIFIED** until Phase 6 builds the adapter and contract tests (T1). T2 requires owner-supplied sandbox credentials.

## Candidates to evaluate

- **SSLCommerz** — order validation API and IPN listener; amount must be validated server-side; refund API may require separate enablement and server-IP whitelisting.
- **bKash** — tokenized checkout with execute/query flow, BDT only.
- **Nagad** — refund and sandbox availability unclear; requires Nagad's own documentation.
- **Card processing through an eligible gateway** — depends on merchant eligibility.

All of the above must be re-verified against official provider documentation and the signed contract. Notes here come from public sources and are not commitments.

## Comparison criteria

Merchant eligibility and onboarding documents (trade licence, BIN/VAT, DBID); supported methods and currencies; fees and settlement time; refund support and enablement; callback/IPN security; reconciliation report format; sandbox quality; support responsiveness; dispute and chargeback handling.

## Adapter contract (mandatory)

```ts
interface PaymentAdapter {
  initiate(input: InitiatePayment): Promise<InitiateResult>;
  verify(reference: string): Promise<VerifiedPayment>;
  refund(input: RefundRequest): Promise<RefundResult>;
  refundStatus(reference: string): Promise<RefundResult>;
  parseCallback(request: SignedCallbackRequest): Promise<CallbackEvent>;
}
```

Requirements: normalise provider statuses; match reference, amount and currency; store provider IDs; validate callbacks; be idempotent; retry with dead-letter handling; redact diagnostics; support sandbox mode; contract tests with fixtures covering success, failure, timeout, replay and out-of-order events; fail safely when the provider is unavailable (disable that method, keep COD if enabled).

## PCI

Card data never touches the application. Only gateway-hosted pages or redirects are used. No PAN, CVV or full track data is stored, logged or transmitted through our servers.
