# Contributing

## Setup

```bash
npm ci
cp .env.example .env          # then edit local values; never commit .env
cd infrastructure/docker && docker compose up -d
cd apps/api && npx prisma migrate deploy
```

Node.js 20.9+ is required (this project is verified on Node 24). Install scripts are disabled by `.npmrc`; if a package genuinely needs one, allow-list it explicitly with a reason.

## Development

```bash
npm run dev:api          # http://localhost:4000/api/v1/health
npm run dev:storefront   # http://localhost:3000
npm run dev:admin        # http://localhost:3001
npm run dev:worker
```

## Quality gate

```bash
npm run format:check
npm run lint
npm run typecheck        # builds shared packages first
npm run test
npm run build
bash scripts/secret-scan.sh
bash scripts/scope-check.sh
```

Or run `scripts/verify-phase.sh <phase>` and attach the generated log to `reviews/phase-N/`.

## Rules

- Read `AGENTS.md` and `WORKPLAN.md` first. Section 1.1 of the workplan is a hard scope boundary.
- Small, reviewable milestones on a dedicated branch; conventional commit messages.
- Every schema change is a migration. Never edit a deployed schema by hand.
- Never trust client-submitted prices, stock, permissions, payment status or order status.
- Tests must exercise behaviour: real PostgreSQL for transaction-sensitive logic, no mocks standing in for the guarantees under test.
- Update `DECISIONS.md`, `TASKS.md`, `PROGRESS.md` and `CHANGELOG.md` with the change.
- Do not commit secrets, `.env` files, production data or generated build output.

## Documentation

API changes update `docs/api/openapi.yaml`. Workflow changes update the relevant document under `docs/workflows/`. Material architecture decisions get an ADR entry in `DECISIONS.md`.
