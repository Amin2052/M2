# System context

```mermaid
flowchart LR
  C[Customer] --> EDGE[CDN + WAF]
  EDGE --> SF[Storefront - Next.js]
  S[Staff] --> ADM[Admin - Next.js]
  SF --> API[API - NestJS]
  ADM --> API
  API --> PG[(PostgreSQL 17)]
  API --> RD[(Redis)]
  API --> OBJ[(Object storage)]
  PG -->|outbox| WK[Worker]
  WK --> RD
  WK --> OBJ
  WK --> PAY[Payment provider]
  WK --> COU[Courier]
  WK --> MSG[SMS / Email]
  PAY -->|callback = hint| API
  COU -->|webhook| API
```

## Containers

| Container      | Responsibility                                                               | Notes                                                                 |
| -------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Storefront     | Public, SEO-rendered shop                                                    | Server components for SEO pages; no sensitive data in local storage   |
| Admin          | Staff operations                                                             | Separate origin; unauthenticated in Phase 1, hardened in Phase 2      |
| API            | Business rules, authorization, transactions, provider callbacks              | Modular monolith, REST under `/api/v1`                                |
| Worker         | Outbox relay, notifications, payment polling, reservation expiry, image jobs | Same codebase, separate process                                       |
| PostgreSQL     | Source of truth                                                              | Extensions `pg_trgm`, `citext`; append-only audit and movement tables |
| Redis          | Queue, rate limiting, OTP throttling                                         | Persistence on; `noeviction`                                          |
| Object storage | Product media, review/return images, documents                               | S3-compatible; uploads re-encoded and stripped                        |

## Module boundaries (API)

`auth`, `staff`, `catalog`, `media`, `inventory`, `pricing`, `cart`, `checkout`, `orders`, `payments`, `refunds`, `shipping`, `returns`, `reviews`, `wishlist`, `notifications`, `content`, `support`, `reports`, `settings`, `audit`.

Rules: a module owns its tables and exposes a service interface; cross-module reads go through that interface, not through another module's repository; provider access sits behind adapters; extraction into a separate service requires a measured justification and a logged decision.

## Deliberately excluded infrastructure

Search cluster (unless the Phase 3 spike fails), message brokers, microservices, connection pooler (only if the managed database limit is reached), data warehouse.
