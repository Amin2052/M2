# Bangladesh e-commerce website

Customer storefront plus a basic admin panel for running an online store, sharing one API and one PostgreSQL database. BDT is the base and charge currency.

**Status: Phase 1 — foundation.** The monorepo, design tokens, API health endpoint, worker skeleton, database migration baseline, CI and documentation exist. Catalog, checkout, payments and admin modules are built in later phases; the UI currently shows an explicit "foundation" page rather than pretending to be a shop.

## Stack

| Layer              | Choice                                        |
| ------------------ | --------------------------------------------- |
| Storefront / Admin | Next.js 16.5, React 19.3, Tailwind CSS 4      |
| API                | NestJS 12.6, TypeScript, REST under `/api/v1` |
| Worker             | Node.js process from the same codebase        |
| Database           | PostgreSQL 17, Prisma 7.10                    |
| Queue/cache        | Redis 7, BullMQ (Phase 2)                     |
| Validation         | Zod 4 schemas shared through `@bd/validation` |

## Layout

```text
apps/
  storefront/   customer shop (Next.js App Router)
  admin/        staff panel (Next.js App Router)
  api/          NestJS modular monolith + Prisma schema/migrations
  worker/       background jobs process
packages/
  contracts/    shared API contracts
  validation/   shared Zod schemas and normalizers
  design-tokens/ shared colour, type and layout tokens
docs/           architecture, workflows, operations, requirements
infrastructure/ docker compose for local PostgreSQL and Redis
scripts/        phase gate, secret scan, scope check
```

## Quick start

```bash
npm ci
cp .env.example .env
cd infrastructure/docker && docker compose up -d && cd ../..

cd apps/api && npx prisma migrate deploy && cd ../..

npm run dev:api          # API      → http://localhost:4000/api/v1/health
npm run dev:storefront   # store    → http://localhost:3000
npm run dev:admin        # admin    → http://localhost:3001  (staff sign-in; seed a super admin via prisma/seed.ts)
```

`DATABASE_URL` must be exported for Prisma commands; the CLI does not read `.env` automatically in Prisma 7.

## Demo catalog

The storefront can be reviewed before any real catalog exists. The seed writes three
categories, one brand and three products, all labelled `(demo)` in their names. It refuses
to run unless it is explicitly asked for, and never runs with `NODE_ENV=production`:

```bash
SEED_DEMO_CATALOG=yes npm run prisma:seed:demo -w @bd/api
```

Delete the demo rows from the admin catalog before launch; they are not real products,
and their prices, names and descriptions are invented for layout review only.

## Checks

```bash
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run build
```

`scripts/verify-phase.sh <n>` runs the full gate and writes evidence into `reviews/phase-n/`.

## Documentation

- `WORKPLAN.md` — product scope, rules, phases and gates (condensed repository copy; see `BLOCKERS.md` B-1)
- `AGENTS.md` — canonical rules for any agent working here
- `DECISIONS.md` — architecture and provisional business decisions
- `PROGRESS.md`, `TASKS.md`, `OWNER_ACTIONS.md`, `BLOCKERS.md` — live state
- `docs/architecture/database-erd.md`, `docs/architecture/threat-model.md`
- `docs/workflows/` — order, payment, stock reservation, returns/refunds
- `docs/operations/deployment.md`
- `docs/api/openapi.yaml`
