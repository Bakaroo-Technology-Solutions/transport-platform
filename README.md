# Transportation Management Platform Monorepo

Multi-tenant transportation management platform with a public SaaS website, an authenticated operations application, and dedicated driver, rider or guardian, and organization portal experiences. The repository is structured as a monorepo with a Spring Boot backend, a React frontend, shared delivery assets, and platform documentation.

## Repository Layout

```text
.
|-- backend/   Spring Boot API, multi-tenant domain services, security, audit, Flyway
|-- frontend/  React + TypeScript + Material UI public site, app shell, and portals
|-- infra/     Local run scripts
|-- docs/      Architecture and requirements documents
`-- .github/   CI workflow and Copilot instructions
```

## Current Platform Surface

- Public-facing website with marketing, pricing, FAQ, contact, and application entry points.
- Role-aware authentication and recovery flows that lead into tenant-scoped application experiences.
- Internal operations application for platform and company users, including domains such as tenants, users, roles, riders, drivers, vehicles, routes, rides, dispatch, compliance, billing, reports, incidents, notifications, and settings.
- Dedicated portals for drivers, riders or guardians, and organizations, each with scoped navigation and feature visibility.
- Multi-tenant backend with feature-oriented modules, JWT-based security, audit logging, tenant context propagation, and Flyway-managed schema evolution.
- Direct local runtime for Spring Boot and the Vite frontend, with MySQL running on the host machine.

## Stack

- Backend: Java 25, Spring Boot 3.5.13, Spring Security, Spring Data JPA, Flyway, MySQL, springdoc OpenAPI
- Frontend: React 18, TypeScript 5, Vite 6, Material UI 6, Axios, React Router 6
- Infra: PowerShell local run scripts, GitHub Actions

## Local Development

### Prerequisites

- Java 25
- Maven 3.9+
- Node.js 22+
- Local MySQL 8+

If your machine does not have JDK 25 installed, local backend compile and test commands will fail because the Maven build targets Java release 25.

### Local Database

```powershell
mysql -u transport -p
```

Make sure your local MySQL instance is running and that the backend database credentials match the configured environment variables.

Defaults expected by the backend if you do not override them:

- Database URL: `jdbc:mysql://localhost:3306/transport_platform?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC`
- Username: `transport`
- Password: `transport`

Create the `transport_platform` database if needed, or let MySQL create it automatically with `createDatabaseIfNotExist=true`. Adjust `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, or `MYSQL_PASSWORD` if your local MySQL setup differs.

### Start the Backend and Both Websites

From the repository root:

```powershell
./infra/scripts/start-local.ps1
```

Services:

- Public website: `http://localhost:3007`
- Admin application and role portals: `http://localhost:3008`
- Backend: `http://localhost:8082/api`
- MySQL: `localhost:3306`
- Backend health: `http://localhost:8082/api/actuator/health`
- Swagger UI in local or dev profiles: `http://localhost:8082/api/swagger-ui/index.html`

Stop all local processes with:

```powershell
./infra/scripts/stop-local.ps1
```

### Start Individually

Backend:

```powershell
Set-Location backend
mvn spring-boot:run
```

If test-compilation failures unrelated to runtime startup block local execution, use:

```powershell
mvn -Dmaven.test.skip=true spring-boot:run
```

Backend API docs:

- Swagger UI: `http://localhost:8082/api/swagger-ui/index.html`
- OpenAPI JSON: `http://localhost:8082/api/v3/api-docs`

Frontend:

```powershell
Set-Location frontend
npm ci
npm run dev
```

The public Vite server runs on port `3007` (`npm run dev`) and the admin server on `3008` (`npm run dev:admin`). Both proxy `/api` to `http://localhost:8082`. Production builds create separate `frontend/dist/public` and `frontend/dist/admin` sites and verify their bundle isolation.

Frontend validation build:

```powershell
Set-Location frontend
npm run build
```

## Application Areas

- Public site (`https://transport.bakaroo.com`): `/`, `/solutions`, `/features`, `/pricing`, `/faq`, `/contact`, `/apply`
- Admin site (`https://admin.transport.bakaroo.com`): `/login`, `/forgot-password`, `/reset-password`, `/unauthorized`
- Internal app shell: authenticated platform and company administration areas such as `/dashboard`, `/dispatch`, `/rides`, `/drivers`, `/vehicles`, `/billing`, and related management views
- Driver portal: `/portal/driver/...`
- Rider or guardian portal: `/portal/rider/...`
- Organization portal: `/portal/organization/...`

## Environment Variables

Use a local `.env` file or shell environment variables for sensitive settings.

Backend:

- `APP_SECURITY_JWT_SECRET`
- `APP_BOOTSTRAP_PLATFORM_ADMIN_EMAIL`
- `APP_BOOTSTRAP_PLATFORM_ADMIN_PASSWORD`
- `APP_SECURITY_ALLOWED_ORIGINS`
- `SPRING_DATASOURCE_URL`
- `SPRING_DATASOURCE_USERNAME`
- `SPRING_DATASOURCE_PASSWORD`
- `MYSQL_HOST`
- `MYSQL_PORT`
- `MYSQL_DATABASE`
- `MYSQL_USER`
- `MYSQL_PASSWORD`
- `DB_URL`
- `DB_USERNAME`
- `DB_PASSWORD`

Frontend:

- `VITE_API_BASE_URL` defaulting to `/api`

For non-Docker AWS deployment, keep `VITE_API_BASE_URL=/api` when the frontend and backend are served behind the same host, or set it to the full backend URL such as `https://api.example.com/api` when they are deployed separately.

## Production Deployment

For the complete backend, admin and public frontend, Android, and iOS release procedure, see the [Transport release runbook](docs/transport-release-runbook.md). It includes current commands, release checklists, recovery steps, and the automation plan. The [release parameter catalog](docs/transport-release-parameters.md) covers required and optional secrets, variables, defaults, and signing inputs.

See [deployment/README.md](deployment/README.md) for the unified Lightsail/EC2 SSH
release workflow, selective backend/frontend deployments, verified SSH hosts,
MySQL TLS, HTTPS setup, configuration, and rollback procedures. The pipeline is
adapted from `bingo-platform` while retaining Transport's `/api` context, port
8082, schema, service and document paths.

Deployments run after reviewed PR merges into `main`; manual releases on `main`
can select `all`, `backend`, or `frontend`. Local development remains unchanged.

## Troubleshooting

- Swagger UI is available only in `local` and `dev` profiles at `http://localhost:8082/api/swagger-ui/index.html`.
- Production profile disables Swagger/OpenAPI endpoints by default.
- Backend health checks are exposed at `http://localhost:8082/api/actuator/health`.
- If local backend startup is blocked by unrelated stale test compilation, use `mvn -Dmaven.test.skip=true spring-boot:run` only as a temporary local workaround.
- Frontend production validation should be run from `frontend/` with `npm run build`.

## Delivery Standards

- Keep backend code feature-oriented. Shared technical concerns stay in `common`, domain capabilities live under `features`.
- Keep frontend code feature-oriented. Shared runtime infrastructure belongs under `src/app` and `src/shared`; business-facing modules belong under `src/features`.
- Preserve tenant awareness and response contracts in all future modules.
- Keep public site, admin application, and portal experiences aligned in terminology and UX behavior.

## Documentation Map

- [docs/architecture.md](docs/architecture.md) for the current platform architecture and application layers.
- [docs/requirements.md](docs/requirements.md) for the delivered platform surface and deferred areas.
- [backend/README.md](backend/README.md) for backend-focused development notes.
- [frontend/README.md](frontend/README.md) for frontend-focused development notes.

### Keeping API contracts synchronized

Backend API schemas are the source of truth for both web and mobile contracts.
Dependency installation in `frontend` or `mobile` installs a repository-local
pre-commit hook. For an existing checkout, install it once:

```sh
node scripts/install-git-hooks.mjs
```

Commits containing backend Java changes, schema-generation changes, or generated
contracts automatically regenerate and stage both client contract files. This
requires Maven, the project's Java version, and Node. Unrelated UI commits skip
this step. The hook refuses partially staged contract inputs or outputs and
untracked backend Java sources, so unfinished changes cannot enter the generated
contracts. Stage those changes together or stash unfinished work before retrying.
Existing custom hooks are preserved; the installer explains how to integrate the
check into them.

To synchronize without committing, run from the repository root:

```sh
node scripts/sync-api-contracts.mjs --clean
node --test scripts/check-api-contracts.test.mjs
```

Or run `npm run contracts:sync` in `frontend` or `mobile`. Clean generation also
removes stale compiled DTO classes after deletions or renames. CI retains its
contract drift check as a safeguard when hooks are bypassed.
