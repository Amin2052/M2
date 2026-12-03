# Changelog

All notable changes are recorded here. Format follows Keep a Changelog; versions follow SemVer once the store launches.

## [0.1.0] — 2026-12-03 — Phase 1 foundation

### Added

- npm-workspace monorepo with four deployables: `apps/storefront` and `apps/admin` (Next.js 16.5), `apps/api` (NestJS 12.6.3), `apps/worker`.
- Shared packages: `@bd/contracts` (health and error envelopes, locales), `@bd/validation` (Zod schemas, Bangladesh phone normalization), `@bd/design-tokens`.
- API bootstrap with validated environment, `/api/v1` prefix, CORS allow-list, correlation IDs, graceful shutdown and `GET /api/v1/health`.
- Worker runtime with graceful shutdown.
- Prisma 7.10.1 configuration (`prisma.config.ts`) and baseline migration enabling `pg_trgm` and `citext` and creating `settings`.
- Docker Compose for PostgreSQL 17 and Redis 7 (append-only persistence, `noeviction`).
- CI workflow: frozen install, format, lint, typecheck, tests, build, migrations against real PostgreSQL, secret scan and scope check; third-party actions pinned to commit SHAs.
- Documentation set: `WORKPLAN.md`, `AGENTS.md`, `DECISIONS.md`, ERD, state machines, threat model, deployment notes and governance files.
- Scripts: `scripts/verify-phase.sh`, `scripts/secret-scan.sh`, `scripts/scope-check.sh`.
