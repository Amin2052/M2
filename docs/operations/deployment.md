# Deployment

## Environments

| Environment        | Purpose            | Data                                           |
| ------------------ | ------------------ | ---------------------------------------------- |
| Local              | Development        | Docker PostgreSQL + Redis; seed/demo data only |
| Shared development | Integration        | Separate database; no production data          |
| Staging / UAT      | Acceptance testing | Anonymised or synthetic data only              |
| Production         | Live store         | Real data; restricted access                   |

Separate credentials per environment. No production data in development without approved anonymisation.

## Local

```bash
cp .env.example .env
cd infrastructure/docker && docker compose up -d
cd apps/api && npx prisma migrate deploy
```

Services: PostgreSQL 17 (`5432`), Redis 7 (`6379`). Redis runs append-only with `maxmemory-policy noeviction` so queued jobs are not evicted.

## Builds

All four apps build from the repository root:

```bash
npm ci
npm run build
```

- `apps/api` and `apps/worker` compile with `tsc` to `dist/`.
- `apps/storefront` and `apps/admin` use Next.js with `output: "standalone"` for small runtime images.

Production images must not include the Prisma CLI, dev dependencies, source maps or `.env` files. Database migrations run as a separate release step (`prisma migrate deploy`) before the new API version takes traffic, with a backup taken first for risky migrations.

## Release process

1. CI green on the release commit (format, lint, typecheck, tests, build, migrations, secret and scope checks).
2. Backup the database.
3. Apply migrations.
4. Deploy API, then worker, then storefront and admin.
5. Smoke test health, homepage, product detail, checkout start and admin login.
6. Watch error rate, latency, queue depth and payment verification failures.
7. Tag the release and update `CHANGELOG.md`.

Rollback: redeploy the previous image; migrations must be forward-compatible (additive first, destructive changes in a later release). Every release has a documented rollback plan.

## Configuration

All configuration is environment variables, documented in `.env.example`. Provider credentials are injected by the platform secret store, never committed and never displayed in the admin UI — the admin shows only masked connection status.

## Not yet done

Production hosting is not selected (D-7) and no deployment exists. Production deployment and go-live are owner actions.
