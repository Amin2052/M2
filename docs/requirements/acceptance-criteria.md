# Acceptance criteria and verification matrix

Every criterion must be supported by an actual command, test or documented manual check. A criterion with no evidence is not met.

## Phase 1 — foundation (complete)

| Criterion                                         | Evidence                                                                                  | Status                                |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------- |
| A new developer can run the project from the docs | `README.md` quick start; commands executed in this environment                            | Met                                   |
| CI runs on pull requests                          | `.github/workflows/ci.yml` (workflow not yet executed on GitHub)                          | Configured, not yet exercised         |
| No secrets committed                              | `scripts/secret-scan.sh` passes; `.env.example` holds names only                          | Met                                   |
| All apps build                                    | `npm run build` — API, worker, storefront, admin                                          | Met                                   |
| Health endpoints work                             | live `GET /api/v1/health` → 200 JSON with correlation ID                                  | Met                                   |
| Migrations run on a clean database                | `prisma validate` locally; apply job against PostgreSQL 17 in CI; not runnable in this VM | Partially met (see `BLOCKERS.md` B-2) |

## Later phases — criteria summary

| Phase | Key criteria                                                                                                                                                                                                                                                                                 |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2     | Unauthenticated/unauthorized calls fail; suspended staff lose access; permission changes audited; rate limits work; privilege-escalation tests pass; OTP sent, verified, throttled and capped; failed jobs retry without duplicates                                                          |
| 3     | Duplicate SKUs and option combinations rejected; drafts private; significant edits do not overwrite live version; variants and media render; search spike passes; keyboard and responsive checks; structured data and sitemap validate; translation fallback; mobile Core Web Vitals budgets |
| 4     | Concurrent purchases cannot oversell; every stock change has a movement; unauthorized adjustment refused; restock notifications only when stock is positive; balances reconcile to movements                                                                                                 |
| 5     | Guest COD checkout completes; carts never reserve stock; checkout revalidates price/stock/coupon/shipping; duplicate submit creates one order; lookup discloses nothing unverified; snapshots survive catalog edits; wishlists private                                                       |
| 6     | Redirects never mark paid; duplicate callbacks create no duplicate transactions; pending attempts block new charges; refunds cannot exceed captured; reconciliation list surfaces mismatches; integration at T1                                                                              |
| 7     | Courier statuses map to internal states; stale tracking shows its timestamp; outage does not corrupt state; no pickup option; stock deducted once per shipment; integration at T1                                                                                                            |
| 8     | Only valid transitions; partial refunds correct; restock only after approved disposition; historical documents unchanged; notification retries without duplicates                                                                                                                            |
| 9     | Unpublished reviews hidden; unsubscribe honored; cookie preferences honored; CMS preview matches published output; expired banners hidden; sensitive inquiries need verification; reports reconcile; export permissions enforced                                                             |
| 10    | No unresolved critical/high finding; critical journeys pass; payment and stock reconciliation pass; restore demonstrated; alerts active; rollback tested; owner-only items listed, never claimed                                                                                             |

## Non-functional targets

- WCAG 2.2 AA on storefront and admin.
- Mobile-first storefront; desktop-first admin.
- Core Web Vitals budgets on mobile for home, listing, detail and search.
- Bangla rendering verified on real devices, including wrapping and number formatting.
- Load tested at expected traffic before launch.
