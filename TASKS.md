# TASKS

Status: `DONE` · `IN PROGRESS` · `TODO` · `BLOCKED`

## Phase 1 — Foundation, architecture, environment — DONE

| ID    | Task                                                                                            | Status                     | Evidence                                                                                         |
| ----- | ----------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------ |
| P1-01 | Inspect repository state                                                                        | DONE                       | Empty tree except an unrelated `000.srt`; one commit, branch `freebuff/ad6722a2a2d49ef56b979b97` |
| P1-02 | Monorepo: `apps/{storefront,admin,api,worker}`, `packages/{contracts,validation,design-tokens}` | DONE                       | `npm run build`                                                                                  |
| P1-03 | Strict TypeScript, ESLint flat config, Prettier                                                 | DONE                       | `npm run typecheck`, `npm run lint`, `npm run format:check`                                      |
| P1-04 | Docker Compose for PostgreSQL 17 + Redis 7                                                      | DONE (config)              | `infrastructure/docker/docker-compose.yml`; Docker unavailable in the agent VM (B-2)             |
| P1-05 | `.env.example` with names only                                                                  | DONE                       | `.env.example`                                                                                   |
| P1-06 | CI: install, format, lint, typecheck, test, build, migrations, secret scan, scope check         | DONE (config)              | `.github/workflows/ci.yml`; actions pinned to SHAs                                               |
| P1-07 | Health endpoint on the API                                                                      | DONE                       | Live `GET /api/v1/health` returned 200 with correlation ID                                       |
| P1-08 | Worker process skeleton with graceful shutdown                                                  | DONE                       | `apps/worker`, unit test                                                                         |
| P1-09 | Prisma 7 baseline migration and config                                                          | DONE (local apply pending) | `prisma validate` passes; apply verified in CI job (B-2)                                         |
| P1-10 | ADRs, threat model, ERD and state-machine documents                                             | DONE                       | `DECISIONS.md`, `docs/`                                                                          |
| P1-11 | Governance files and supervisor contract                                                        | DONE                       | `AGENTS.md`, `PROGRESS.md`, `OWNER_ACTIONS.md`, `BLOCKERS.md`                                    |
| P1-12 | Provider-onboarding and legal-review packs                                                      | DONE                       | `OWNER_ACTIONS.md`                                                                               |

## Phase 2 — Authentication, admin access, core infrastructure — TODO

| ID    | Task                                                                 | Depends on | Notes                                                               |
| ----- | -------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------- |
| P2-01 | `employees`/`roles`/`permissions` schema + migration                 | —          | Argon2id hashes; deny-by-default permission model                   |
| P2-02 | Staff login/logout, sessions, revocation, login history              | P2-01      | HttpOnly, SameSite, rotation on login and privilege change          |
| P2-03 | Password reset with hashed single-use tokens                         | P2-02      | Rate limited, no account enumeration                                |
| P2-04 | RBAC guards and permission policy service                            | P2-01      | Backend enforcement; privilege-escalation tests                     |
| P2-05 | Mandatory 2FA (TOTP) for privileged roles, optional otherwise        | P2-02      | Recovery codes hashed, single-use                                   |
| P2-06 | Audit service and append-only `audit_events`                         | P2-02      | Application role cannot update/delete                               |
| P2-07 | Settings store and typed settings API                                | P2-01      | Uses the Phase 1 `settings` table                                   |
| P2-08 | Notification foundation: adapters, OTP service, outbox, relay, queue | —          | Log/mock providers; throttle by phone+device+IP; daily SMS cost cap |
| P2-09 | Worker queue processors with retries and dead letters                | P2-08      | BullMQ; no duplicate deliveries                                     |
| P2-10 | Admin shell, navigation, shared UI components                        | P2-02      | Loading/empty/error/permission-denied states                        |
| P2-11 | Locale infrastructure (en/bn, `Intl`, per-locale slugs, +880 input)  | —          | Bangla digits/dates/currency formatting                             |

## Cross-phase backlog

P3 catalog · P4 inventory · P5 checkout/orders · P6 payments · P7 courier · P8 returns/refunds · P9 content/reports · P10 hardening — see `WORKPLAN.md` section 8.
