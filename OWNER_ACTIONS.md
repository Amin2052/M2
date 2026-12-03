# OWNER_ACTIONS

Only the owner can complete these. The agent never performs them, never invents the missing facts and never claims them done. Items are grouped by lead time; the longest-lead items start now.

## 1. Long-lead onboarding (start immediately)

### 1.1 Payment gateway (Decision D-13, blocks Phase 6 T2)

- [ ] Shortlist and compare SSLCommerz, bKash, Nagad and a card-capable gateway on merchant eligibility, fees, refund support, callback security, reconciliation reports, sandbox quality, settlement time and support.
- [ ] Confirm the documents each requires (trade licence, BIN/VAT, DBID, bank account, NID, company details).
- [ ] Apply for sandbox credentials, then production credentials. Accept the provider's terms.
- [ ] Ask each provider in writing: refund API availability and enablement steps, server-IP whitelisting, IPN signature scheme, settlement report format, chargeback process.
- [ ] Provide credentials through a secret manager — never in chat, a file in the repository, or a commit.

### 1.2 Courier (Decision D-13, blocks Phase 7 T2)

- [ ] Compare Pathao Courier, Steadfast and RedX on coverage, COD handling, cancellation rules, pricing, webhook authentication and rate limits.
- [ ] Sign the contract and obtain sandbox plus production credentials.
- [ ] Confirm whether the provider signs webhooks; if not, confirm an alternative verification method.

### 1.3 SMS and email (Decision D-16, blocks Phase 2 T2)

- [ ] Select a Bangladesh SMS provider; register the sender ID and complete regulatory/KYC steps.
- [ ] Select a transactional email provider; verify the sending domain with SPF, DKIM and DMARC.
- [ ] Provide credentials and the approved sender identities.

### 1.4 Business registration and legal

- [ ] Provide legal business name, address, contact details and the DBID/BIN/trade-licence status (D-18).
- [ ] Have a qualified Bangladesh lawyer review: the Personal Data Protection Act 2026 obligations, Digital Commerce Operation Guidelines 2021 requirements (Bangla terms, delivery and refund windows, advance-payment limits), consumer-protection rules and invoice requirements (D-4, D-8, D-14).
- [ ] Supply final policy texts (privacy, terms, returns/refunds, shipping, cookie, payment) in English and Bangla.
- [ ] Decide tax/VAT treatment: registered or not, inclusive or exclusive pricing, invoice format (D-8).

## 2. Business configuration

- [ ] Confirm single stock pool (D-2) and prepaid reservation TTL (D-1; default 20 minutes).
- [ ] Confirm cancellation rights by order status (D-3).
- [ ] Set COD policy and maximum amount (D-10; provisional 5,000 BDT cap with OTP-verified phone).
- [ ] Confirm whether email is mandatory at checkout (D-11; provisional optional).
- [ ] Choose admin-enabled display currencies (D-6; charging stays in BDT).
- [ ] Confirm review eligibility policy (D-12).
- [ ] Approve retention periods and the data-subject-request process (D-14).
- [ ] Approve RPO/RTO targets (D-15).
- [ ] Choose a map provider and accept its display licensing terms (D-17).
- [ ] Decide hosting region and budget, and confirm the legal position on data localisation (D-7).
- [ ] Supply catalog and opening-stock data in the agreed template (D-19), or approve a manual data-entry plan.

## 3. Repository and infrastructure

- [ ] Commit the verbatim master workplan as `WORKPLAN.md` (the condensed repository copy is a faithful summary, not the source text — B-1).
- [ ] Confirm repository visibility and whether feature branches may be pushed (currently a private-project assumption).
- [ ] Provide hosting, database and object-storage accounts when Phase 10 deployment preparation begins.
- [ ] Run real UAT, deliver staff training, perform the production restore drill, sign off provider contracts and policies, and authorise production launch.

## 4. Decisions the agent has already provisioned (for review)

See the provisional table in `DECISIONS.md`. Each is reversible configuration; confirm or change the value before launch.
