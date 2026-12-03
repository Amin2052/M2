# ADR 0001 — Modular monolith in a single monorepo

**Date:** 2026-12-03 · **Status:** Accepted

## Context

The product is one online store with a customer storefront and a staff panel, sharing catalog, order, payment and inventory data. Expected traffic is small-to-medium and the team is small.

## Options

1. **Modular monolith** — one API deployment with strict module boundaries, plus a separate worker process.
2. **Microservices** — separate catalog, order, payment and notification services.
3. **Serverless functions per endpoint.**

## Decision

Modular monolith. One NestJS API with module-per-domain, one worker from the same codebase, two Next.js frontends, shared packages for contracts, validation and design tokens, one PostgreSQL database.

## Rationale

- Transactional invariants (stock reservation, order creation, refund limits) cross domains and are simplest and safest inside one database transaction.
- A single deployment keeps local development, migrations and CI reviewable.
- Module boundaries keep a later extraction possible without a rewrite.
- Microservices would add distributed transactions, tracing and deployment complexity with no measured need.

## Consequences

- Discipline is required to avoid a tangled shared module; enforced by review and the scope check.
- Scaling is vertical or by running more API instances; the worker scales independently.
- A future extraction must be justified by measurement and logged in `DECISIONS.md`.

## Reversal cost

Medium — module boundaries make extraction feasible, but transaction boundaries would need redesign.
