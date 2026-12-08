# Transport release parameter catalog

Use this catalog with the [release runbook](transport-release-runbook.md). It lists the repository-defined GitHub secret and variable names, deployment inputs, backend runtime settings, frontend build settings, mobile build and signing settings, and parameters needed by the proposed publishing pipeline.

Values below are checked-in defaults, fixed settings, or clearly marked examples. They are not an export of currently configured GitHub or server values. `REPLACE_WITH_...` means an environment-specific value must be supplied; it is not a working credential. Live credentials belong in GitHub Actions secrets or the approved secret manager, not in this document or a committed environment file.

**Scope:** deployment-related configuration explicitly consumed by this repository, plus important Spring configuration properties used by the application. Standard operating-system environment variables and arbitrary framework overrides are not a finite application parameter set. Proposed publishing parameters are identified separately because existing workflows do not consume them.

## 1 Precedence and where values belong

1. The production workflow explicitly maps `secrets.NAME` and `vars.NAME` into its job/step environment. Merely creating another repository variable does not expose it to a script.
2. `production_config.py` accepts only its declared secret/variable keys, validates them, and generates the systemd environment. Fixed values override configurable inputs during serialization.
3. systemd loads `/opt/transport-platform/.env`. Explicit Java command arguments fix several settings again, including production profile, loopback listener, port, schema validation, and migration location.
4. Spring's base YAML is overlaid by `application-prod.yml`; local/dev defaults are not the deployment defaults. Code-only settings not exported by the serializer cannot be changed just by adding a GitHub variable.
5. Frontend `VITE_*` settings are embedded at build time. Mobile Expo configuration and `EXPO_PUBLIC_*` values are also build inputs. Restarting the backend does not update either client binary.

Use repository **secrets** for credentials, keys, and protected deployment connection details. Use repository **variables** for nonsecret configuration. Environment-level secrets/variables require the workflow job to reference that GitHub environment; the existing deploy job has no `environment:` declaration. If moving configuration into a protected environment, wire that job explicitly.

## 2 GitHub Actions secrets

All names in this table are referenced by the existing production deployment workflow. Secret value examples describe the required format; they are placeholders, not credentials. Backend-only credentials are unnecessary for a frontend-only deployment, but are required when their consuming backend setting is enabled or mandatory.

| Secret name | Requirement | Value format or example | Notes |
| --- | --- | --- | --- |
| `APP_BOOTSTRAP_PLATFORM_ADMIN_PASSWORD` | Only for legacy password bootstrap | REPLACE_WITH_RANDOM_PASSWORD_AT_LEAST_20_CHARACTERS | No usable production default. Enable only deliberately with APP_BOOTSTRAP_PLATFORM_ADMIN_ENABLED=true; remove after bootstrap. |
| `APP_PRIVACY_ENCRYPTION_KEYS` | Required for backend | phi_v1:REPLACE_WITH_BASE64_32_RANDOM_BYTES | Comma-separated key-id:base64-key entries. Each key is 32 decoded bytes; retain prior decrypt keys. Key IDs use 1–32 letters/digits/underscore/hyphen. |
| `APP_PRIVACY_LOOKUP_KEY` | Required for backend | REPLACE_WITH_DISTINCT_BASE64_32_RANDOM_BYTES | Exactly 32 decoded bytes, distinct from MFA and every privacy encryption key. Coordinate any rotation with lookup-data migration. |
| `APP_SECURITY_JWT_SECRET` | Required for backend | REPLACE_WITH_RANDOM_SIGNING_SECRET | Validator requires at least 32 bytes in its UTF-8 representation; generate cryptographically random material once. No development fallback for production. |
| `APP_SECURITY_MFA_ENCRYPTION_KEY` | Required for backend | REPLACE_WITH_BASE64_32_RANDOM_BYTES | Must decode to exactly 32 bytes. Preserve existing key or enrolled authenticator secrets become unreadable. |
| `EXPO_ACCESS_TOKEN` | Conditional on Expo push account security | REPLACE_WITH_EXPO_ACCESS_TOKEN_OR_LEAVE_EMPTY | Backend token sent to Expo when configured; code permits empty. Native FCM/APNs credentials are separate. Do not embed this token in mobile client settings. |
| `LIGHTSAIL_HOST` | Required for SSH targets | REPLACE_WITH_APP_HOST_DNS | Secrets preferred; vars.LIGHTSAIL_HOST is a fallback. Example shape: transport-host.example.com. |
| `LIGHTSAIL_KNOWN_HOSTS` | Required for workflow SSH | REPLACE_WITH_VERIFIED_OPENSSH_HOST_ENTRY | Public trust data stored as a secret by this workflow. Must contain the deployment host and independently verified fingerprint. |
| `LIGHTSAIL_SSH_KEY` | Alternative to B64 key | REPLACE_WITH_PRIVATE_KEY | Complete OpenSSH private key; real line breaks or supported literal \n form. Do not configure an unrelated app key. |
| `LIGHTSAIL_SSH_KEY_B64` | One SSH private-key form required | REPLACE_WITH_BASE64_PRIVATE_KEY | Preferred. Base64 of the complete unencrypted deployment private-key file; prepare-ssh.py decodes it. Takes precedence over raw key. |
| `LIGHTSAIL_USER` | Required for SSH targets | ubuntu | Secrets preferred; vars.LIGHTSAIL_USER is a fallback. Must be the authorized deployment account, not the runtime transport identity. |
| `MICROSOFT_GRAPH_CLIENT_SECRET` | Required for production backend email | REPLACE_WITH_GRAPH_CLIENT_SECRET_VALUE | Use the credential value, not the Azure secret identifier. Pair with tenant/client IDs and approved Graph application permissions. |
| `MYSQL_PASSWORD` | Required for backend | REPLACE_WITH_TRANSPORT_DB_PASSWORD | Password of MYSQL_USER, supplied by database administrator/secret manager. |

### Secret generation and transfer

For a **new** environment, generate each cryptographic key independently with `openssl rand -base64 32` in an approved secure terminal and store the result immediately in the secret manager. Use a different invocation for JWT, MFA, privacy encryption, and privacy lookup material. For the keyring, prefix the privacy encryption value with its key ID, such as `phi_v1:`. Set `APP_PRIVACY_ACTIVE_KEY_ID=phi_v1` separately as a GitHub variable.

Do not regenerate these values on a repeat release. Back up the keyring and lookup/MFA keys with protected recovery references. Base64 is encoding, not encryption. Never paste generated values into a PR, screenshot, CI log, or this file.

GitHub does not provide plaintext readback of saved Actions secret values. `gh secret list` can confirm names, not recover values. Recover missing credentials from the approved vault or perform a planned rotation. Do not replace an unknown encryption key simply to satisfy a missing-setting check.

The configuration importer sends values to GitHub using stdin. Its private input path is `deployment/aws/github-actions.env`; enter literal values, not `$(...)` expressions. It validates the entire file before writing settings and does not deploy anything.

## 3 GitHub Actions variables

The following variables are read by `deploy.yml`. “Workflow fallback” means the literal value when the repository variable is absent. “Set explicitly” identifies values that must be configured for a production backend despite permissive-looking workflow fallbacks.

| Variable name | Requirement | Value to configure | Workflow fallback | Meaning |
| --- | --- | --- | --- | --- |
| `APP_ADMIN_URL` | Default usable | `https://admin.transport.bakaroo.com` | `https://admin.transport.bakaroo.com` | Different HTTPS origin from public site. |
| `APP_AUTH_PASSWORD_RESET_BASE_URL` | Optional derived value | `https://admin.transport.bakaroo.com/reset-password` | None / empty | Empty resolves from APP_ADMIN_URL. Validator requires that exact admin reset path. |
| `APP_AUTH_REQUIRE_MFA_FOR_PRIVILEGED_ACCOUNTS` | Explicit policy | `true` | `true` | Workflow/prod/parser default true; importer example currently says false. Choose deliberately. |
| `APP_BOOTSTRAP_PLATFORM_ADMIN_EMAIL` | Conditional on legacy mode | `admin@bakaroo.com` | None / empty | Example only. Required when legacy password bootstrap is enabled. |
| `APP_BOOTSTRAP_PLATFORM_ADMIN_EMAILS` | Conditional | `apps@bakaroo.com` | `apps@bakaroo.com,equarhishe@gmail.com` | Example approved recipient; workflow fallback is apps@bakaroo.com,equarhishe@gmail.com. Review actual intended recipients. |
| `APP_BOOTSTRAP_PLATFORM_ADMIN_EMAIL_ENABLED` | Explicit policy | `false` | `true` | Recommended false after setup. Workflow defaults true; parser defaults false. Enabling requires valid recipient list and working email. |
| `APP_BOOTSTRAP_PLATFORM_ADMIN_ENABLED` | Optional legacy mode | `false` | `false` | Mutually exclusive with email bootstrap. |
| `APP_DOCUMENT_SCAN_ENABLED` | Optional policy | `false` | `false` | Set true only with a ready local ClamD. Malware scanning skipped when false; access checks and encryption remain. |
| `APP_DOCUMENT_SCAN_PORT` | Optional | `3310` | `3310` | 1–65535; must match loopback ClamD configuration. |
| `APP_DRIVER_DOCUMENT_STORAGE_MAX_TENANT_BYTES` | Optional | `1073741824` | `1073741824` | 1 GiB; validator minimum 10485760 bytes. Used by document storage quotas. |
| `APP_DRIVER_DOCUMENT_STORAGE_MAX_TENANT_FILES` | Optional | `10000` | `10000` | Minimum 1 file. |
| `APP_EMAIL_ENABLED` | Set explicitly | `true` | `false` | Fallback false is rejected for backend production by validator/startup. |
| `APP_EMAIL_FROM` | Set explicitly | `notifications@bakaroo.com` | None / empty | Example only; use the authorized sending mailbox. |
| `APP_EMAIL_PROVIDER` | Set explicitly | `microsoft-graph` | `logging` | Fallback logging is not production delivery. |
| `APP_LOGGING_LEVEL_APP` | Optional | `INFO` | `INFO` | Only INFO, WARN, ERROR, OFF accepted by production validator; no DEBUG/TRACE. |
| `APP_LOGGING_LEVEL_ROOT` | Optional | `INFO` | `INFO` | Only INFO, WARN, ERROR, OFF accepted by production validator; no DEBUG/TRACE. |
| `APP_LOGGING_LEVEL_SECURITY` | Optional | `INFO` | `INFO` | Only INFO, WARN, ERROR, OFF accepted by production validator; no DEBUG/TRACE. |
| `APP_LOGGING_LEVEL_SQL` | Optional | `WARN` | `WARN` | Only INFO, WARN, ERROR, OFF accepted by production validator; no DEBUG/TRACE. |
| `APP_LOGGING_LEVEL_SQL_BIND` | Optional | `OFF` | `OFF` | Only INFO, WARN, ERROR, OFF accepted by production validator; no DEBUG/TRACE. |
| `APP_LOGGING_LEVEL_WEB` | Optional | `WARN` | `WARN` | Only INFO, WARN, ERROR, OFF accepted by production validator; no DEBUG/TRACE. |
| `APP_PRIVACY_ACTIVE_KEY_ID` | Set explicitly | `phi_v1` | None / empty | Must name a key present in the secret keyring; nonsecret, stored as a variable. |
| `APP_PUBLIC_URL` | Default usable | `https://transport.bakaroo.com` | `https://transport.bakaroo.com` | Public HTTPS origin, no path or trailing slash. |
| `APP_PUSH_ENABLED` | Set explicitly | `true` | `false` | Fallback false is rejected for backend production. |
| `APP_PUSH_PROVIDER` | Set explicitly | `expo` | `logging` | Fallback logging does not send notifications. |
| `APP_SECURITY_ALLOWED_ORIGINS` | Default usable | `https://transport.bakaroo.com,https://admin.transport.bakaroo.com` | `https://transport.bakaroo.com,https://admin.transport.bakaroo.com` | Comma-separated origins; must include both deployed sites. |
| `LIGHTSAIL_HOST` | Legacy fallback | `REPLACE_WITH_APP_HOST_DNS` | None / empty | Use a repository secret with this name for the preferred path. |
| `LIGHTSAIL_USER` | Legacy fallback | `ubuntu` | None / empty | Use a repository secret with this name for the preferred path. |
| `MICROSOFT_GRAPH_CLIENT_ID` | Set explicitly | `REPLACE_WITH_APPLICATION_CLIENT_UUID` | None / empty | Application/client ID, not secret. |
| `MICROSOFT_GRAPH_TENANT_ID` | Set explicitly | `REPLACE_WITH_DIRECTORY_TENANT_UUID` | None / empty | Directory/tenant ID, not app tenant business ID. |
| `MYSQL_HOST` | Set explicitly | `REPLACE_WITH_RDS_DNS_HOST` | None / empty | DNS hostname used for TLS identity verification; example shape db.example.internal. |
| `MYSQL_PORT` | Default usable | `3306` | `3306` | Integer 1–65535. |
| `MYSQL_USER` | Set explicitly | `transport` | None / empty | Transport-scoped database user; actual provisioned name must match. |
| `VITE_GOOGLE_MAPS_API_KEY` | Conditional on web Maps | `REPLACE_WITH_RESTRICTED_BROWSER_MAPS_KEY` | None / empty | Public browser key; restrict origins/APIs. Missing key disables Maps-dependent availability. |

## 4 Fixed and generated workflow parameters

These names exist in workflow code; they are not additional repository secrets to invent. Values are computed or fixed by the current workflow.

| Name | Source | Value | Usage |
| --- | --- | --- | --- |
| target | workflow_dispatch input | auto; choices auto, frontend, backend, all | all excludes mobile. Dispatch only on main. |
| DEPLOY_ID | Generated | <merge-SHA-or-github.sha>-<run_id>-<run_attempt> | Per-attempt deployment identity; not APP_RELEASE_ID. |
| MYSQL_DATABASE | Fixed | transport_platform | Other schema names rejected. |
| APP_DOCUMENT_SCAN_HOST | Fixed | 127.0.0.1 | Remote scanner rejected by validator. |
| APP_PUSH_EXPO_URL | Fixed | https://exp.host/--/api/v2/push/send | Custom endpoint rejected by validator. |
| VITE_API_BASE_URL | Fixed | /api | Same-origin Nginx proxy. |
| VITE_PUBLIC_SITE_URL | Derived | vars.APP_PUBLIC_URL or production public URL | Setting an independent GitHub variable with this name has no effect in deploy.yml. |
| VITE_ADMIN_SITE_URL | Derived | vars.APP_ADMIN_URL or production admin URL | Setting an independent GitHub variable with this name has no effect in deploy.yml. |
| DEPLOY_TARGET | Step generated | inputs.target or auto | Input passed to change selector. |
| EVENT_NAME | GitHub generated | github.event_name | Determines merge-versus-manual selection. |
| PR_NUMBER | GitHub generated | github.event.pull_request.number | Only present for PR event. |
| GH_REPO | GitHub generated / local tool input | github.repository; local example owner/transport-platform | Also used by settings importer. |
| GH_TOKEN | Built-in secret token | github.token | Workflow token for PR file-list reads; do not create a new persistent token unnecessarily. |
| CONFIG_TARGET | Step generated | backend when backend selected; otherwise frontend | Chooses validation scope. |
| SSH_KEY | Step generated / local path | <RUNNER_TEMP>/transport-ssh/key | Written after validated SSH material is prepared. |
| SSH_KNOWN_HOSTS_FILE | Step generated / local path | <RUNNER_TEMP>/transport-ssh/known_hosts | Verified known-host file; deleted after job. |
| GITHUB_SHA | GitHub generated | Full workflow checkout/event commit | Fallback for client diagnostic release identity. |
| RUNNER_TEMP | GitHub generated | Runner private temporary directory | Credential preparation and temporary PR file list. |
| GITHUB_ENV | GitHub generated | Runner environment transfer file | Path used to export SSH file locations to later steps. |
| GITHUB_OUTPUT | GitHub generated | Runner step output file | Selector writes backend/frontend/any booleans. |
| NODE_ENV | Native build step | Production for release configuration; explicit production recommended | Native CI targets example.invalid and produces test artifacts. |
| EXPO_PUBLIC_API_BASE_URL | Native CI fixed | https://example.invalid/api | Never reuse native CI output as a production store binary. |

The two privacy secrets are injected on backend validation/deployment steps, not the job-wide environment. Their names are still required GitHub secrets. `LIGHTSAIL_HOST`/`LIGHTSAIL_USER` appear in both secret and variable inventories because migration fallback supports either; the secret wins.

## 5 Production serializer defaults

This table enumerates every `DEFAULTS` entry in `production_config.py`. These are **parser defaults**, not necessarily the values supplied by GitHub. Use sections 2–4 for workflow overrides and required production choices. Empty means the parser starts with an empty string; a required setting is subsequently rejected unless supplied.

| Code key | Parser default | Classification |
| --- | --- | --- |
| `APP_ADMIN_URL` | `https://admin.transport.bakaroo.com` | Nonsecret input; see workflow mapping or notes |
| `APP_AUTH_REQUIRE_MFA_FOR_PRIVILEGED_ACCOUNTS` | `true` | Nonsecret input; see workflow mapping or notes |
| `APP_BOOTSTRAP_PLATFORM_ADMIN_EMAIL` | Empty | Nonsecret input; see workflow mapping or notes |
| `APP_BOOTSTRAP_PLATFORM_ADMIN_EMAILS` | Empty | Nonsecret input; see workflow mapping or notes |
| `APP_BOOTSTRAP_PLATFORM_ADMIN_EMAIL_ENABLED` | `false` | Nonsecret input; see workflow mapping or notes |
| `APP_BOOTSTRAP_PLATFORM_ADMIN_ENABLED` | `false` | Nonsecret input; see workflow mapping or notes |
| `APP_BOOTSTRAP_PLATFORM_ADMIN_PASSWORD` | Empty | Secret input; see section 2 |
| `APP_DOCUMENT_SCAN_ENABLED` | `false` | Nonsecret input; see workflow mapping or notes |
| `APP_DOCUMENT_SCAN_HOST` | `127.0.0.1` | Nonsecret input; see workflow mapping or notes |
| `APP_DOCUMENT_SCAN_PORT` | `3310` | Nonsecret input; see workflow mapping or notes |
| `APP_DRIVER_DOCUMENT_STORAGE_MAX_TENANT_BYTES` | `1073741824` | Nonsecret input; see workflow mapping or notes |
| `APP_DRIVER_DOCUMENT_STORAGE_MAX_TENANT_FILES` | `10000` | Nonsecret input; see workflow mapping or notes |
| `APP_EMAIL_ENABLED` | `false` | Nonsecret input; see workflow mapping or notes |
| `APP_EMAIL_FROM` | Empty | Nonsecret input; see workflow mapping or notes |
| `APP_EMAIL_PROVIDER` | `logging` | Nonsecret input; see workflow mapping or notes |
| `APP_LOGGING_LEVEL_APP` | `INFO` | Nonsecret input; see workflow mapping or notes |
| `APP_LOGGING_LEVEL_ROOT` | `INFO` | Nonsecret input; see workflow mapping or notes |
| `APP_LOGGING_LEVEL_SECURITY` | `INFO` | Nonsecret input; see workflow mapping or notes |
| `APP_LOGGING_LEVEL_SQL` | `WARN` | Nonsecret input; see workflow mapping or notes |
| `APP_LOGGING_LEVEL_SQL_BIND` | `OFF` | Nonsecret input; see workflow mapping or notes |
| `APP_LOGGING_LEVEL_WEB` | `WARN` | Nonsecret input; see workflow mapping or notes |
| `APP_PRIVACY_ACTIVE_KEY_ID` | Empty | Nonsecret input; see workflow mapping or notes |
| `APP_PRIVACY_ENCRYPTION_KEYS` | Empty | Secret input; see section 2 |
| `APP_PRIVACY_LOOKUP_KEY` | Empty | Secret input; see section 2 |
| `APP_PUBLIC_URL` | `https://transport.bakaroo.com` | Nonsecret input; see workflow mapping or notes |
| `APP_PUSH_ENABLED` | `false` | Nonsecret input; see workflow mapping or notes |
| `APP_PUSH_EXPO_URL` | `https://exp.host/--/api/v2/push/send` | Nonsecret input; see workflow mapping or notes |
| `APP_PUSH_PROVIDER` | `logging` | Nonsecret input; see workflow mapping or notes |
| `APP_SECURITY_ALLOWED_ORIGINS` | `https://transport.bakaroo.com,https://admin.transport.bakaroo.com` | Nonsecret input; see workflow mapping or notes |
| `APP_SECURITY_MFA_ENCRYPTION_KEY` | Empty | Secret input; see section 2 |
| `EXPO_ACCESS_TOKEN` | Empty | Secret input; see section 2 |
| `MICROSOFT_GRAPH_CLIENT_ID` | Empty | Nonsecret input; see workflow mapping or notes |
| `MICROSOFT_GRAPH_CLIENT_SECRET` | Empty | Secret input; see section 2 |
| `MICROSOFT_GRAPH_TENANT_ID` | Empty | Nonsecret input; see workflow mapping or notes |
| `MYSQL_DATABASE` | `transport_platform` | Nonsecret input; see workflow mapping or notes |
| `MYSQL_PORT` | `3306` | Nonsecret input; see workflow mapping or notes |
| `VITE_API_BASE_URL` | `/api` | Nonsecret input; see workflow mapping or notes |
| `VITE_GOOGLE_MAPS_API_KEY` | Empty | Nonsecret input; see workflow mapping or notes |

The additional accepted keys without defaults are `MYSQL_HOST`, `MYSQL_USER`, and `APP_AUTH_PASSWORD_RESET_BASE_URL`, plus SSH and secret inputs above. `APP_PUBLIC_URL`/`APP_ADMIN_URL` guide deployment/build/reset derivation; the serializer removes those two origins from the backend runtime file. Browser build settings and SSH credentials are not serialized into the service environment.

## 6 Fixed backend runtime environment

The serializer writes these settings to the root-owned systemd environment. Do not add a GitHub variable to override them. Change deployment code and review the resulting operational/security behavior if they must change.

| Runtime key | Fixed value |
| --- | --- |
| `APP_DRIVER_DOCUMENT_STORAGE_ROOT` | `/opt/transport-platform/documents/driver-documents` |
| `APP_SECURITY_REFRESH_COOKIE_PATH` | `/api/v1/auth` |
| `APP_SECURITY_REFRESH_COOKIE_SAME_SITE` | `Lax` |
| `APP_SECURITY_REFRESH_COOKIE_SECURE` | `true` |
| `APP_VEHICLE_DOCUMENT_STORAGE_ROOT` | `/opt/transport-platform/documents/vehicle-documents` |
| `SERVER_ADDRESS` | `127.0.0.1` |
| `SERVER_PORT` | `8082` |
| `SERVER_SERVLET_CONTEXT_PATH` | `/api` |
| `SPRING_FLYWAY_ENABLED` | `true` |
| `SPRING_FLYWAY_LOCATIONS` | `classpath:db/migration` |
| `SPRING_JPA_HIBERNATE_DDL_AUTO` | `validate` |
| `SPRING_JPA_SHOW_SQL` | `false` |
| `SPRING_PROFILES_ACTIVE` | `prod` |

| Derived runtime key | Value or source |
| --- | --- |
| `SPRING_DATASOURCE_URL` | `jdbc:mysql://<MYSQL_HOST>:<MYSQL_PORT>/transport_platform?sslMode=VERIFY_IDENTITY&allowPublicKeyRetrieval=false&serverTimezone=UTC` |
| `SPRING_DATASOURCE_USERNAME` | Configured `MYSQL_USER` |
| `SPRING_DATASOURCE_PASSWORD` | Secret `MYSQL_PASSWORD` |
| `APP_AUTH_PASSWORD_RESET_BASE_URL` | Configured valid admin reset URL, otherwise `APP_ADMIN_URL + /reset-password` |
| `APP_SECURITY_JWT_SECRET` | Secret value passed through |
| `TZ` | `UTC` set in systemd units |

The environment file also contains applicable `APP_*`, `MICROSOFT_*`, and `EXPO_*` parser settings after validation. It is written with mode 0600 and parsed by systemd, not sourced by a shell. Never copy its contents into release evidence.

## 7 Backend code settings outside workflow wiring

These settings are available in YAML, Spring binding, or Java code but are not all accepted/exported by the production configuration serializer. “Code only” means an explicit reviewed workflow/serializer change is needed to make a new GitHub setting effective. Spring can bind additional properties in other launch contexts; that does not mean the production workflow exports them.

| Key or property | Value | Code source | Release treatment |
| --- | --- | --- | --- |
| `APP_PRIVACY_ALLOW_LEGACY_READS` | `false` | app.privacy.allow-legacy-reads | Code only. Keep false after maintenance; offline maintenance constructs crypto with legacy reads false. |
| `MICROSOFT_GRAPH_SCOPES` | `https://graph.microsoft.com/.default` | app.microsoft.graph.scopes | Code only; default scopes are used by current production workflow. |
| `APP_SECURITY_LOGIN_IP_MAX_REQUESTS` | `100` | app.security.auth-rate-limit.login-max-requests | Explicit YAML environment placeholder; not exported by current serializer. |
| `SPRING_DATASOURCE_URL / DB_URL` | `See base application.yml nested fallback` | spring.datasource.url | Local/custom launch fallback; production serializer supplies a TLS-verified URL. |
| `SPRING_DATASOURCE_USERNAME / DB_USERNAME / MYSQL_USER` | `root in base YAML` | spring.datasource.username | Local/custom fallback only; production supplies Transport user. |
| `SPRING_DATASOURCE_PASSWORD / DB_PASSWORD / MYSQL_PASSWORD` | `Local base YAML has a development fallback` | spring.datasource.password | Do not use development fallback for release; production requires a real password. |
| `MYSQL_HOST / MYSQL_PORT` | `localhost / 3311 in base YAML` | Nested local datasource fallback | Production defaults to port 3306 and requires remote DNS host. |
| `APP_DRIVER_DOCUMENT_STORAGE_ROOT` | `./var/driver-documents in Java` | app.driver-document-storage.root | Production fixed absolute root from section 6. |
| `APP_VEHICLE_DOCUMENT_STORAGE_ROOT` | `./var/vehicle-documents in Java` | app.vehicle-document-storage.root | Production fixed absolute root from section 6. |
| `app.auth.password-reset-ttl` | `PT2H` | YAML and AuthFlowProperties | Two hours. Code property; not a configured GitHub variable. |
| `app.security.jwt.issuer` | `transport-platform` | YAML and SecurityProperties | Code property; keep stable across clients. |
| `app.security.jwt.access-token-ttl` | `PT15M` | YAML and SecurityProperties | 15 minutes; not a GitHub input. |
| `app.security.jwt.refresh-token-ttl` | `P7D` | YAML and SecurityProperties | 7 days; not a GitHub input. |
| `app.security.auth-rate-limit.enabled` | `true` | YAML and SecurityProperties | Code property. |
| `app.security.auth-rate-limit.window` | `PT1M` | YAML and SecurityProperties | One minute. |
| `app.security.auth-rate-limit.refresh-max-requests` | `30` | YAML and SecurityProperties | Code property. |
| `app.security.auth-rate-limit.forgot-password-max-requests` | `5` | YAML and SecurityProperties | Code property. |
| `app.security.api-docs-enabled` | `false in production; true in local/dev` | Profile YAML | Do not enable production API docs by copying dev profile. |
| `app.multi-tenant.header-name` | `X-Tenant-Id` | YAML and TenantProperties | Tenant header contract; code setting. |
| `app.dev-seed.enabled` | `false unless enabled` | DevelopmentSeedConfiguration | Development seed policy; never enable for production. |
| `spring.profiles.default` | `local` | Base YAML | Production systemd explicitly launches prod. |
| `spring.config.import` | `optional:file:../.env.local[.properties]` | Local profile | Local-only override file; not production configuration. |
| `spring.servlet.multipart.max-file-size` | `10MB` | Base YAML | Single upload maximum. |
| `spring.servlet.multipart.max-request-size` | `11MB` | Base YAML | Total multipart request maximum. |
| `spring.task.scheduling.pool.size` | `6` | Base YAML | Scheduling pool size. |
| `spring.jpa.open-in-view` | `false` | Base YAML | Keep lazy DB work out of request-view lifetime. |
| `spring.jpa.properties.hibernate.jdbc.time_zone` | `UTC` | Base YAML | Database/JPA timestamp handling. |
| `spring.flyway.baseline-on-migrate` | `true` | Base YAML | Migration behavior; review when changing database provenance. |
| `server.forward-headers-strategy` | `framework` | Production YAML | Reverse-proxy header interpretation. |
| `management.endpoints.web.exposure.include` | `health,info,notificationDelivery,metrics` | YAML | Exposure is not permission; retain private/authorized operational access. |
| `management.endpoint.health.probes.enabled` | `true` | Base YAML | Readiness probe availability. |

Local/dev CORS defaults contain `http://localhost:3007,http://127.0.0.1:3007,http://localhost:3008,http://127.0.0.1:3008`; local/dev refresh-cookie secure defaults to false. Production forces secure cookies and requires both HTTPS origins. Local profile enables SQL/bind DEBUG/TRACE logging; production deployment rejects DEBUG/TRACE. Never use local/dev profiles as production fallbacks.

Production YAML explicitly makes bootstrap email/password values empty unless supplied, overriding base development placeholders. No checked-in development password is a deployable production credential. The example importer sets privileged MFA false while production defaults true; section 3 calls out the explicit choice required.

## 8 Frontend build parameters

| Key | Default or value | Requirement and location |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` | Required same-origin production value; fixed by workflow. |
| `VITE_PUBLIC_SITE_URL` | Production public URL; development http://localhost:3007 | Build-time value; workflow derives from APP_PUBLIC_URL. |
| `VITE_ADMIN_SITE_URL` | Production admin URL; development http://localhost:3008 | Build-time value; workflow derives from APP_ADMIN_URL. |
| `VITE_GOOGLE_MAPS_API_KEY` | Empty | Conditional browser Maps key; build-visible, never a server secret. |
| `APP_RELEASE_ID` | GITHUB_SHA, otherwise short Git SHA; development fallback in Vite config | Optional explicit diagnostic build ID; source-map archiver and Vite consume it. Workflow does not currently set it. |
| `GITHUB_SHA` | Runner full commit SHA | Built-in release-ID fallback. |
| `VITE_RELEASE_ID` | Defined by vite.config.ts from releaseId() | Generated build define; setting an environment variable of this name does not override the config define. |
| `VITE_SITE_KIND` | admin for Vite mode admin; otherwise public | Generated build define; build script selects modes. |
| `DEV` | Vite-generated boolean | Framework build mode, not an application secret. |

Frontend development and preview ports are 3007 public and 3008 admin. The dev proxy targets `http://localhost:8082`. Production Nginx serves both generated outputs; those local ports are not deployment GitHub variables. `APP_RELEASE_ID`, client diagnostic IDs, and the separately generated `DEPLOY_ID` can differ; record their mapping.

## 9 Mobile application and environment parameters

All client API URLs, app IDs, Expo project IDs, and native Maps client keys are discoverable in a distributed app. They are configuration rather than backend credentials. Keep signing/API publishing secrets exclusively on the build/publishing runner.

| Key | Default or example value | Condition and effect |
| --- | --- | --- |
| `EXPO_PUBLIC_API_BASE_URL` | `https://transport.bakaroo.com/api` | Preferred build API URL; app.config.js falls back to API_BASE_URL then app.json. Store builds must use the intended HTTPS endpoint. |
| `API_BASE_URL` | `app.json production API URL when absent` | Secondary Expo build override; not the Vite key. |
| `AWS_API_BASE_URL` | `https://transport.bakaroo.com/api` | Shared installer/Play builder input; Play script overwrites EXPO_PUBLIC_API_BASE_URL with it and checks backend health. |
| `LOCAL_API_BASE_URL` | `Android emulator http://10.0.2.2:8082/api; iOS simulator http://127.0.0.1:8082/api` | Local-only; physical devices require explicit reachable LAN URL. Not a production endpoint. |
| `EXPO_PUBLIC_EXPO_PROJECT_ID` | `80182d4a-8191-4f8c-9d44-7937ad4d94c2 via shared defaults` | First Expo project override in app.config.js. |
| `EXPO_PUBLIC_EAS_PROJECT_ID` | `80182d4a-8191-4f8c-9d44-7937ad4d94c2 via shared defaults` | Second project override. Shared helper exports both names. |
| `EAS_PROJECT_ID` | `app.json extra.eas.projectId when no higher override` | Third project override; no EAS build/submit workflow is implied. |
| `EXPO_APPLE_TEAM_ID` | `5YW3888543 from app.json` | Override the Apple team before prebuild; identifier is not a credential. Must match authorized signing assets. |
| `DEVELOPMENT_TEAM` | `EXPO_APPLE_TEAM_ID or app.json team through helper` | Xcode/helper input; app.config.js reads EXPO_APPLE_TEAM_ID, not DEVELOPMENT_TEAM directly. |
| `GOOGLE_MAPS_API_KEY` | `Empty` | Optional native Maps configuration plugin input. Restrict by bundle/package/signing identity as applicable. |
| `EXPO_ANDROID_GOOGLE_SERVICES_FILE` | `Auto-discovered google-services.json or native path` | Preferred path to Android Firebase native resource; resolve before prebuild. |
| `GOOGLE_SERVICES_JSON` | `Empty` | Secondary Android config-file path; not JSON inline content. |
| `EXPO_IOS_GOOGLE_SERVICES_FILE` | `Auto-discovered GoogleService-Info.plist or native path` | Preferred iOS resource-file path when used. |
| `GOOGLE_SERVICES_INFO_PLIST` | `Empty` | Secondary iOS resource-file path; not plist inline content. |
| `EXPO_PUBLIC_SIMULATOR_SESSION_STORAGE` | `false` | Keep false for release. Runtime fallback additionally requires __DEV__; it is not production secure storage. |
| `APP_RELEASE_ID` | `GITHUB_SHA then short Git SHA; development on failure` | Optional mobile diagnostic release ID; set consistently for the candidate. |
| `NODE_ENV` | `production for production release helpers` | Use production for distribution, development for development runtime. |
| `TRANSPORT_RUNTIME_PROFILE` | `dev or prod set by --dev/--prod` | Shared helper control; both profiles default to AWS backend unless --env local selected. |
| `TRANSPORT_NODE_ENV` | `development for dev; production for prod` | Helper-derived NODE_ENV input. |
| `TRANSPORT_PROFILE_ENV_NAME` | `aws` | Helper-derived backend environment selector. |
| `EXPO_PUBLIC_APP_ENV` | `dev or prod when configure_environment_resources runs` | Exported profile label; app.config.js does not independently use it to select API URL. |
| `ANDROID_HOME` | `Installed SDK; macOS helper fallback $HOME/Library/Android/sdk` | Toolchain path. Hosted runner path varies. |
| `ANDROID_SDK_ROOT` | `ANDROID_HOME or installed SDK path` | SDK alias consumed by helpers/tools. |
| `TRANSPORT_ANDROID_JAVA_HOME` | `macOS JDK 17 discovery when available` | Android-specific JDK override; Linux CI/operator environments must supply a suitable path for the Play helper. |
| `JAVA_HOME` | `Derived JDK 17 for Android; JDK 25 for backend` | Do not use a single incompatible JDK for both build types. |
| `TRANSPORT_NODE_HOME` | `$HOME/.local/node-v24.20.0-darwin-<architecture> when present` | Optional mobile helper Node override; otherwise PATH Node must satisfy version check. |
| `ANDROID_SERIAL` | `Empty` | Optional adb target selector for device installation, not store publication. |
| `IOS_DEVICE_UDID` | `Empty` | Optional physical iOS install target. |
| `SIMULATOR_UDID` | `Empty` | Optional simulator target; helpers may install to multiple booted simulators. |
| `WORKSPACE` | `TransportPlatform.xcworkspace` | Optional installer override under mobile/ios. |
| `SCHEME` | `TransportPlatform` | Optional Xcode installer scheme override. |
| `APP_ID` | `com.bakaroo.transport.app` | Optional installer app identity override; keep approved ID. |
| `DERIVED_DATA_PATH` | `mobile/.build/ios-simulator or mobile/.build/ios-device` | Optional Xcode output override per installer. |

Native resource lookup in app.config.js tries explicit preferred path, alias path, then project-root and generated-native defaults. Shared install helpers may select `google-services.dev.json` / `google-services.prod.json` and corresponding `GoogleService-Info.<profile>.plist` files when present. An explicit store pipeline must reproduce the intended resource selection; the Play bundle script does not call the entire push-profile helper sequence.

`mobile/scripts/common.sh` automatically calls `load_mobile_env` when sourced, including by the Play builder and install helpers. If `mobile/.env` exists, it is sourced as shell code with exported assignments and can overwrite values already supplied by CI or the operator. Release workspaces must have no `mobile/.env` unless its contents were explicitly reviewed for that release. Verify the effective API endpoint and signing inputs after helper loading, without logging secret values. Use explicit CI environment and secret-file restoration for repeatable builds.

### Checked in mobile metadata

| Code key | Checked-in value | Release action |
| --- | --- | --- |
| `expo.name` | Transport Platform | Store-facing application display metadata. |
| `expo.slug` | transport-platform-mobile | Expo project slug. |
| `expo.version` | 1.0.0 | User-visible version; update deliberately in candidate. |
| `expo.scheme` | transport | Deep-link scheme; test incoming links. |
| `expo.ios.bundleIdentifier` | com.bakaroo.transport.app | Must match store/provisioning. |
| `expo.android.package` | com.bakaroo.transport.app | Must match Play record. |
| `expo.ios.appleTeamId` | 5YW3888543 | Fallback team; override explicitly only for authorized team changes. |
| `expo.extra.eas.projectId` | 80182d4a-8191-4f8c-9d44-7937ad4d94c2 | Expo push project identity. |
| `expo.extra.apiBaseUrl` | https://transport.bakaroo.com/api | Fallback production endpoint. |
| `expo.ios.supportsTablet` | false | Phone-only product support setting. |
| `expo.userInterfaceStyle` | automatic | System appearance support. |
| `expo.ios.config.usesNonExemptEncryption` | false | Submission declaration in code; re-evaluate against actual functionality before submission. |
| `expo.ios.infoPlist.UIBackgroundModes` | location | Background location entitlement/configuration; preserve reviewer explanation. |
| `expo.android.softwareKeyboardLayoutMode` | resize | Keyboard behavior. |
| `expo.android.blockedPermissions` | android.permission.RECORD_AUDIO | Camera plugin also disables microphone/audio requests. |
| `transportVersionCode` | Gradle property passed from Play build-number argument | No checked-in native-generation customization consumes this property. Set `expo.android.versionCode` in `mobile/app.json` before prebuild, pass the same reserved number to the builder, and verify the resulting AAB manifest. |
| `expo.ios.buildNumber` | No explicit checked-in value | Allocate and set before native generation/archive; no automatic allocator wired. |

Android requested permissions include camera, fine/background location, foreground service/location, receive boot completed, and vibrate. Native optional-hardware plugin validates hardware feature declarations. Target/min/compile SDK values derive from the generated Expo/native toolchain, not a GitHub release variable; inspect the resolved manifest/Gradle configuration for each store artifact. Generated native files are not the durable source of application version/configuration policy.

## 10 Mobile signing and publishing inputs

| Key or asset | Requirement | Example value or format | Current consumer |
| --- | --- | --- | --- |
| `TRANSPORT_UPLOAD_STORE_FILE` | Android store bundle unless existing key.properties is used | `/secure/transport-upload.jks` | playstoreBuild.sh; absolute path or supported home-relative path. |
| `TRANSPORT_UPLOAD_STORE_PASSWORD` | Same condition | `REPLACE_WITH_KEYSTORE_PASSWORD` | Store secret; not client configuration. |
| `TRANSPORT_UPLOAD_KEY_ALIAS` | Same condition | `transport-upload` | Alias must already exist in approved keystore; value is an example. |
| `TRANSPORT_UPLOAD_KEY_PASSWORD` | Same condition | `REPLACE_WITH_KEY_PASSWORD` | Store secret; preserve approved upload key. |
| `android/key.properties` | Alternative existing configuration | `storeFile`, `storePassword`, `keyAlias`, `keyPassword` entries | Existing file takes precedence over TRANSPORT_UPLOAD_* variables. Keep mode 0600; never commit. |
| Play builder positional build number | Required | Reserved positive integer greater than latest uploaded version code | bash playstoreBuild.sh <number>; not GitHub input today. |
| `IOS_EXPORT_OPTIONS_PLIST` | Required by runbook command pattern | `/secure/transport-export-options.plist` | Runbook recipe only; no existing CI store export lane. |
| Apple signing certificate/profile and runner keychain | Required for iOS distribution | Approved distribution certificate/private key and valid provisioning | Not populated by existing simulator CI. |
| Android Firebase and APNs credentials | Required for corresponding push delivery | Approved credential files configured for Expo/native push infrastructure | Not identical to EXPO_ACCESS_TOKEN or a Maps key. |
| `RELEASE_ID` | Runbook/operator input | `transport-1.0.1-<sha>` | Used in example recipes to set APP_RELEASE_ID; not a current deploy.yml input. |
| `RELEASE_BUILD_NUMBER` | Runbook/operator input | Reserved Android integer | Example recipe variable; not a current workflow input. |
| `RELEASE_RUN_ID` | Runbook/operator input | GitHub Actions numeric run ID | gh run watch recipe only. |

### Proposed store automation secrets

Choose the upload tool before creating these settings. The following are **proposed names**, not names read by an existing workflow. Map them explicitly when implementing the coordinator. A bare new GitHub secret does not activate publishing.

| Proposed name | Value and storage | Required when |
| --- | --- | --- |
| `ANDROID_UPLOAD_KEYSTORE_B64` | Secret containing Base64 of the approved upload keystore; decode to TRANSPORT_UPLOAD_STORE_FILE | Automated Android store build. |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | Secret containing authorized publisher service-account JSON; materialize a private runner file | Selected upload tool uses service-account authentication. Configure app/track permissions. |
| `APP_STORE_CONNECT_KEY_ID` | Nonsecret variable identifying approved API key | Selected Apple upload automation uses API key authentication. |
| `APP_STORE_CONNECT_ISSUER_ID` | Nonsecret variable for approved issuer UUID | Same condition. |
| `APP_STORE_CONNECT_PRIVATE_KEY` | Secret containing approved .p8 private key; materialize securely | Same condition. |
| `IOS_DISTRIBUTION_CERTIFICATE_B64` | Secret containing approved certificate/private-key export | Local signing lane requires imported distribution identity. |
| `IOS_DISTRIBUTION_CERTIFICATE_PASSWORD` | Secret protecting that export | Same condition. |
| `IOS_PROVISIONING_PROFILE_B64` | Secret containing approved provisioning profile | Lane uses restored profiles rather than managed provisioning. |
| `IOS_KEYCHAIN_PASSWORD` | Ephemeral runner keychain password; secret lifecycle chosen by lane | Signing identity imported into temporary keychain. |
| `MOBILE_PRODUCTION_API_URL` | Variable `https://transport.bakaroo.com/api` | Coordinator explicitly maps to EXPO_PUBLIC_API_BASE_URL / AWS_API_BASE_URL. |
| `MOBILE_RELEASE_TRACK` | Variable/input such as internal for Android testing | Coordinator validates supported track and promotion policy. |

Do not reuse the Android native compilation workflow's ephemeral two-day key or its `https://example.invalid/api` artifact. Do not substitute a simulator archive for iOS distribution. Store API access, app signing, push service authentication, and backend notification credentials are separate responsibilities.

## 11 Direct deployment and one time host setup parameters

| Key | Default or example | Requirement and effect |
| --- | --- | --- |
| `SSH_KEY` | `/secure/transport-deploy-key` | Required private-key file for direct wrappers. Actions generates its own path. |
| `SSH_KNOWN_HOSTS_FILE` | `/secure/transport-known-hosts` | Required verified trust file for direct wrappers. Actions generates its own path. |
| `SERVER` | `LIGHTSAIL_USER@LIGHTSAIL_HOST` | Optional direct deploy override; constrained user@host syntax. Validator may still require host/user inputs. |
| `DEPLOY_ID` | Full Git SHA plus UTC timestamp in direct scripts | Optional override; 1–80 letters/digits/dot/underscore/hyphen. Use a new attempt ID for frontend activation. |
| `APP_DOMAIN` | `transport.bakaroo.com` | One-time web-host setup; domain name without scheme. |
| `ADMIN_DOMAIN` | `admin.$APP_DOMAIN` | One-time setup; `admin.transport.bakaroo.com` for default public domain. |
| `CERTBOT_EMAIL` | `ops@example.com` | Required real operator contact for certificate registration; example must be replaced. |
| `TRANSPORT_KEYTOOL` | Installed Java home `/bin/keytool` | Optional truststore setup utility override on host; not wired from GitHub vars. |
| `TRANSPORT_JAVA_CACERTS` | Installed Java home `/lib/security/cacerts` | Optional standard public-root truststore input. |
| `TRANSPORT_TRUSTSTORE_PATH` | `/etc/transport-platform/database-truststore.jks` | Optional setup script destination; systemd Java command fixes default path. Coordinate both if changing. |
| `TRANSPORT_RDS_CA_BUNDLE_FILE` | Empty; downloads official AWS global bundle | Optional reviewed local CA bundle input for truststore setup. |
| Truststore password | `changeit` in setup and systemd Java arguments | Checked-in integrity/open password for a public certificate truststore; not a database/private-key credential. |

Existing units fix runtime identity `transport`, working directory `/opt/transport-platform/runtime`, backend JVM heap `-Xms512m -Xmx1g`, maintenance heap `-Xms128m -Xmx1g`, refresh-cookie security, and protected writable paths. Restart policy is three total starts per reset with 60-second failure delay. Maintenance timeout is unbounded at systemd level; production Actions job timeout is 45 minutes. These are reviewed code/service settings, not independent GitHub variables.

## 12 Safe verification and maintenance

Confirm configured names without requesting plaintext secret values:

```bash
gh secret list --repo owner/transport-platform
gh variable list --repo owner/transport-platform
```

Use a private terminal for variable listings: some repository variables contain operational hostnames, addresses, or account identifiers even when not classified as credentials. These commands do not validate the runtime file or guarantee a secret is correct.

After exporting the approved settings in a controlled environment, validate without deploying:

```bash
python3 deployment/aws/validate-config.py --target backend
python3 deployment/aws/validate-config.py --target frontend
```

The validator requires SSH configuration by default. `--without-ssh` exists for preparing a host runtime file; do not use it as evidence that deployment SSH is correctly configured. `--write-env <private-path>` serializes the backend environment at mode 0600 and must not target a committed file. Never print the full process environment, use shell tracing around secrets, or upload generated backend.env/.env/key.properties files as public artifacts.

For a changed configuration key, update workflow mapping, validator allowlist/defaults, serializer, consuming code, importer example, tests, and this catalog together as applicable. Keep required conditions explicit. Review changes to key retention, cookie flags, migration policy, and embedded client endpoints as release-affecting changes.

### Repository sources

- [Production workflow](../.github/workflows/deploy.yml), [CI](../.github/workflows/ci.yml), [native compilation](../.github/workflows/mobile-native.yml).
- [Production parser and serializer](../deployment/aws/production_config.py), [importer example](../deployment/aws/github-actions.env.example), [SSH preparation](../deployment/aws/prepare-ssh.py), [truststore setup](../deployment/aws/setup-rds-truststore.sh).
- [Base backend YAML](../backend/src/main/resources/application.yml), [production YAML](../backend/src/main/resources/application-prod.yml), [local YAML](../backend/src/main/resources/application-local.yml), [dev YAML](../backend/src/main/resources/application-dev.yml).
- [Security properties](../backend/src/main/java/com/transportplatform/tms/common/security/SecurityProperties.java), [auth properties](../backend/src/main/java/com/transportplatform/tms/features/auth/application/AuthFlowProperties.java), [maintenance command](../backend/src/main/java/com/transportplatform/tms/common/privacy/PrivacyMaintenanceCommand.java).
- [Frontend environment](../frontend/src/shared/config/env.ts), [Vite config](../frontend/vite.config.ts), [source-map archiver](../frontend/scripts/archive-source-maps.mjs).
- [Mobile config](../mobile/app.config.js), [mobile metadata](../mobile/app.json), [shared build helpers](../mobile/scripts/common.sh), [Android bundle builder](../mobile/scripts/playstoreBuild.sh), [iOS signing plugin](../mobile/plugins/withIosAutomaticSigning.js).

