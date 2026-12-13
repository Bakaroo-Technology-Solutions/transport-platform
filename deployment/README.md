# Transport production deployment

## Local deployment

From the repository root, run `bash deployment/deploy-local.sh`. It stops every
process listening on ports `8081` and `3001`, then starts the backend and admin
frontend on those exact ports. The frontend uses strict port binding; startup
fails instead of switching to another port. The script checks backend health
through both the direct endpoint and the frontend `/api` proxy.

The local MySQL service must already be listening on `3307` with the
`transport_platform` schema. The script leaves the database process running.
Backend settings, including local credentials and CORS origins, come from the
ignored repository-root `.env.local` file. Frontend and backend logs and PID
files are written under `${TMPDIR:-/tmp}/transport-platform-local/`.

Transport now uses the deployment structure reviewed in `bingo-platform`: one
GitHub Actions SSH release workflow, selective application builds, validated
production configuration, protected runtime files, health checks and recovery.
Transport uses its own schema, hostnames and runtime paths on the authorized shared infrastructure. Bingo application data and deployment paths remain separate.

## Release flow

For the end-to-end procedure including mobile distribution, release evidence, recovery, and the automation roadmap, see the [Transport release runbook](../docs/transport-release-runbook.md) and its [parameter catalog](../docs/transport-release-parameters.md).

`.github/workflows/deploy.yml` deploys after an in-repository PR is merged into
`main`. It checks out the merged release and reads the complete PR file list,
including deleted files and both names of renamed files. This covers merge,
squash and rebase strategies; selection does not depend on just the last rebase
commit. The standalone selector retains a first-parent Git fallback when no PR
metadata is supplied. Direct pushes do not deploy. Manual dispatch is
limited to `main`, defaults to `auto`, and also supports explicit `all`, `backend` or `frontend` targets. Runs serialize without
cancelling an in-flight release. Host activation also uses a shared lock to
serialize direct operator deployments.

| Change | Selected application |
| --- | --- |
| `backend/**`, backend activation/service/truststore | Backend |
| `frontend/**`, frontend activation/proxy template | Frontend |
| Shared production configuration | Both |
| Deployment workflow edits alone | None |
| Documentation, deployment tests, mobile-only changes | None |

Only backend and frontend are deployment targets. Mobile is never packaged,
uploaded or published by this workflow, including manual `all` releases.
Mobile tests and generated mobile contract checks remain in CI; APK builds are
handled separately when requested.

Backend releases run Maven verification, including disposable MySQL tests, and
check generated frontend contracts. Frontend releases run tests and a production
build with `VITE_API_BASE_URL=/api`. All selected applications build before SSH
activation. PR CI remains the review gate; require it and deployment validation
in branch protection. The workflow does not modify branch protection.

## Mobile-only account access

Driver, rider and guardian accounts have no web login or web workspace.
They authenticate through the mobile app using `X-Client-Platform: mobile`.
The default web login and refresh reject these roles with a mobile-app message,
even if an account also has a web administrative role. Use a separate account
for administrative web access. Rejected legacy web refreshes revoke only web
refresh sessions and do not sign out the user's mobile sessions.

## One-time split from the combined website

Wait for admin DNS before cutover. Build with `cd frontend && npm run build`;
this produces isolated `dist/public` and `dist/admin` bundles. Stage and activate
the two-site release using `activate-frontend.sh`, then run `setup-web-host.sh`
to expand the certificate and install both vhosts. Activation retains root
aliases for the previous proxy during this transition. Preserve the previous
Nginx config and release symlink for rollback.

Verify both homes, login, JS assets, old recovery redirects, and API health.
Set Actions `APP_ADMIN_URL`, both `APP_SECURITY_ALLOWED_ORIGINS`, and the admin
`APP_AUTH_PASSWORD_RESET_BASE_URL`. Apply origins and reset URL to the runtime
environment and restart the backend. Subsequent `deploy-frontend.sh` releases
require HTTPS on both sites and verify both release IDs. Both sites are promoted
atomically together to keep shared contracts and links compatible.

## Runtime contract

Tenant onboarding follows: apply, verify the applicant email, administrator
review, approval, then create a password. Submission sends a single-use,
24-hour link to `/verify-application-email` on the admin site. Explicit
confirmation moves the application from `PENDING_EMAIL_VERIFICATION` to
`SUBMITTED` (ready for review); opening the link alone does not consume it.
Replacement links can be requested on that page using the application reference,
at most once per five minutes. Failed initial email delivery returns an error
and rolls back submission rather than claiming success. Review requires a
verified email, and approval requires `UNDER_REVIEW`.

Application approval creates a pending tenant with the verified applicant as
owner; administrators do not enter a temporary password. Approval emails are delivered to
the owner linked to the approved application even before tenant activation;
ordinary notifications still require active tenant access and the notifications
module. Suspended tenants and users cannot receive queued approval emails.
Approval emails include a single-use email-verification link valid for 24 hours,
at `/verify-email` on the admin site. Owners can request a replacement there
(at most once per five minutes). The emailed link opens a create-password form
without asking the owner to re-enter their email. Submitting a valid password
atomically verifies the email, consumes the link, and invalidates old sessions
and password-reset links. Simply opening the link makes no account changes.
Successful password setup activates the approved pending workspace through the
normal tenant readiness checks. Existing approved owners who already verified
their current email and created a password recover a still-pending workspace
on successful login after deploying this version. Suspended tenants/users,
unapproved owners and incomplete account setup are never auto-activated.

Migration V13 moves legacy `SUBMITTED` and `UNDER_REVIEW` applications back to
`PENDING_EMAIL_VERIFICATION`; those applicants must request a link using their
application reference. Already-approved applications are unchanged.

Approval provisioning and verification-email queuing run in one transaction.
If approval fails, correct the application code and deploy it before retrying
approval through the admin UI; do not manually provision an owner or change
application status in the production database.

| Component | Value |
| --- | --- |
| Public information website | `https://transport.bakaroo.com` |
| Admin application and role portals | `https://admin.transport.bakaroo.com` |
| API and mobile base URL | `https://transport.bakaroo.com/api` |
| Backend listener | `127.0.0.1:8082`, context `/api` |
| Service identity/unit | `transport`, `transport-platform-backend.service` |
| Backend JAR | `/opt/transport-platform/backend.jar` |
| Production environment | `/opt/transport-platform/.env`, root-owned mode 600 |
| Working directory | `/opt/transport-platform/runtime` |
| Writable application data | `/opt/transport-platform/documents`, `/opt/transport-platform/logs` |
| Static release root | `/var/www/transport-platform-releases/<release-id>` |
| Public/admin roots | `/var/www/transport-platform/public`, `/var/www/transport-platform/admin` |
| Current/previous release | `/var/www/transport-platform`, `/var/www/transport-platform.previous` symlinks |
| MySQL schema | `transport_platform` |
| Isolated database CA roots | `/etc/transport-platform/database-truststore.jks` |

The backend is managed only through its systemd unit. Deployment no longer
kills arbitrary processes by port. Nginx serves ports 80/443; production does
not use Vite or expose ports 3007/3008. Each hostname serves its own SPA and
proxies `/api` to port 8082 on the same origin. Cookies remain host-only; the
public entry point does not restore login sessions. Admin pages are excluded
from indexing. Existing public login, recovery and workspace links redirect
to the admin hostname, preserving path and query. Only the exact public actuator health endpoint is proxied; other
actuator endpoints are available to authorized administrators on the private
backend listener. Camera/geolocation remain available to same-origin portals.

## Host and database prerequisites

1. Use an Ubuntu Lightsail/EC2 host with `/usr/bin/java` **25**, Python 3, Nginx,
   curl, tar, iproute2 (`ss`), util-linux (`flock`), OpenSSL, gettext-base (`envsubst`), Certbot and passwordless sudo
   for the deployment SSH account. Allow SSH from the runner and public 80/443;
   keep 8082, 3007 and the database private. The scripts do not provision AWS.
2. Provision `transport_platform` on private MySQL using a separate application
   identity scoped to that schema with the privileges needed by Flyway. Create
   the schema before the first release; Flyway creates application tables but
   cannot connect to a nonexistent database. An authorized database administrator
   can create it with `CREATE DATABASE IF NOT EXISTS transport_platform CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`.
   Supply the database's DNS hostname: JDBC uses `sslMode=VERIFY_IDENTITY`. Backend deployment
   prepares an isolated Java truststore from standard public roots and the
   official AWS RDS root bundle, preserving outbound Graph/Expo HTTPS trust.
3. Point both `transport.bakaroo.com` and `admin.transport.bakaroo.com` to the host (`3.129.120.209` for the current deployment). Configure HTTPS/Nginx once, before
   application deployment. Copy the following relative layout to the host:

   ```text
   deployment/nginx-transport-platform.conf.template
   deployment/aws/setup-web-host.sh
   ```

   Run on the host:

   ```bash
   sudo env APP_DOMAIN=transport.bakaroo.com ADMIN_DOMAIN=admin.transport.bakaroo.com CERTBOT_EMAIL=ops@example.com \
     bash deployment/aws/setup-web-host.sh
   ```

   This changes only Transport's vhosts and `transport-platform` certificate,
   expanding it to cover both hostnames. The public vhost remains available
   while the admin hostname is validated.
   It validates the proxy and restores the previous config/link on failure.
   Certificate renewal reuses system timers. Nginx/certificate changes stay
   separate from routine application releases. After changing the template,
   explicitly rerun this setup; uploading a SPA does not install proxy changes.
   `/health` verifies HTTPS routing only. After application deployment, also
   verify `/`, a JavaScript asset from `index.html`, `/login`, and
   `/api/actuator/health`. A working certificate alone does not confirm the
   frontend files or backend are available.

   The existing `deployment/setup-aws-host.sh` SSH wrapper supports the same
   operation when `LIGHTSAIL_HOST`, `LIGHTSAIL_USER`, `SSH_KEY`,
   `SSH_KNOWN_HOSTS_FILE`, `APP_DOMAIN` and `CERTBOT_EMAIL` are exported.
4. Configure monitoring, data backups/restores, certificate expiry and disk/log
   retention. Release directories and the preceding backend files are retained;
   clean older static releases according to an agreed retention policy, keeping
   targets of both active symlinks. Do not introduce extra backend replicas
   until scheduler/queue ownership and related process state have been reviewed.

## GitHub configuration

Copy `deployment/aws/github-actions.env.example` to the ignored
`deployment/aws/github-actions.env`. Enter literal `KEY=VALUE` values; do not
source that file as shell code. Verify SSH fingerprints out of band and supply
`LIGHTSAIL_KNOWN_HOSTS` with the correct OpenSSH host entry. `ssh-keyscan` output
alone is not trusted. Multiple known-host lines can be represented with literal
`\n` separators in the importer file.

Import explicitly with authenticated `gh`:

```bash
GH_REPO=owner/transport-platform \
  bash deployment/aws/bootstrap-github-actions-config.sh deployment/aws/github-actions.env
```

The importer validates the whole file before writing any repository settings,
never executes values, and sends values over stdin. It does not deploy or
create cloud resources. Empty optional values are skipped: delete obsolete
stored secrets explicitly when disabling a feature.

Required **secrets**:

- `LIGHTSAIL_HOST`, `LIGHTSAIL_USER`: host/account. Existing repository variables
  with those names remain a fallback during migration.
- `LIGHTSAIL_SSH_KEY_B64` (preferred) or `LIGHTSAIL_SSH_KEY`: complete unencrypted
  deployment key. `LIGHTSAIL_KNOWN_HOSTS`: independently verified host entries.
- `MYSQL_PASSWORD`, `APP_SECURITY_JWT_SECRET`: transport database password and
  signing secret containing at least 32 random bytes.

Required **variables**: `MYSQL_HOST`, `MYSQL_USER`; `MYSQL_PORT` defaults to 3306.
`APP_PUBLIC_URL` defaults to `https://transport.bakaroo.com`; `APP_ADMIN_URL`
defaults to `https://admin.transport.bakaroo.com`. CORS must include both origins.
The workflow derives `VITE_PUBLIC_SITE_URL` and `VITE_ADMIN_SITE_URL` from these
variables. API build URL is fixed to `/api`.

Optional settings:

- `APP_AUTH_PASSWORD_RESET_BASE_URL` defaults to the admin `/reset-password` URL.
- `VITE_GOOGLE_MAPS_API_KEY` is a browser-visible Maps key. Restrict its referrers
  and enabled APIs; it is not treated as a backend credential.
- The deployment workflow defaults to email bootstrap for `apps@bakaroo.com` and
  `equarhishe@gmail.com`. This requires real Graph email delivery. Existing
  identities are never modified or emailed again. Outside deployment, bootstrap
  remains disabled by default. See [system administrator bootstrap](aws/ADMIN_BOOTSTRAP.md).
  Legacy single-account password bootstrap remains available but cannot be
  enabled with email bootstrap.
- Graph email requires `APP_EMAIL_ENABLED=true`,
  `APP_EMAIL_PROVIDER=microsoft-graph`, `APP_EMAIL_FROM`, Graph client/tenant ID
  variables and `MICROSOFT_GRAPH_CLIENT_SECRET`. Transport implements Graph and
  logging, so Bingo's SMTP/`graph` provider names are not copied.
- Push requires `APP_PUSH_ENABLED=true`, `APP_PUSH_PROVIDER=expo`, configured
  native push credentials, and optionally the `EXPO_ACCESS_TOKEN` secret.
  Deployment includes push settings; the former workflow omitted them.
- Disabled delivery defaults to logging; logging does not deliver recovery
  email or push messages. Configure real delivery before offering those flows.
- Production logging levels accept INFO/WARN/ERROR/OFF, and reject DEBUG/TRACE
  to avoid exposing bind parameters, reset links or rider records.

Schema, backend port, listener, production profile, migration location,
Hibernate validation, secure refresh cookies and document paths are fixed by
runtime configuration. Old `SERVER_PORT`/`FRONTEND_PORT` repository variables
are no longer used. Update old importer files from the new example rather than
reusing obsolete keys. No AWS access keys or OIDC role are required for SSH
application deployment.

## First cutover from the previous Ubuntu-user service

The new backend deliberately refuses to replace an existing service running as
`ubuntu` or another shared identity. Perform a planned, backed-up cutover once:

1. Save the existing JAR, environment, unit, proxy config and database snapshot.
2. On the host, create the dedicated user and truststore, then stop Transport:

   ```bash
   sudo useradd --system --home /opt/transport-platform --shell /usr/sbin/nologin transport
   sudo bash deployment/aws/setup-rds-truststore.sh
   sudo systemctl stop transport-platform-backend.service
   sudo install -d -o root -g root -m 755 /opt/transport-platform/runtime
   sudo mkdir -p /opt/transport-platform/documents/driver-documents /opt/transport-platform/logs
   sudo chown -R transport:transport /opt/transport-platform/documents /opt/transport-platform/logs
   sudo chmod 750 /opt/transport-platform/documents /opt/transport-platform/logs
   sudo chown root:root /opt/transport-platform/.env
   sudo chmod 600 /opt/transport-platform/.env
   sudo install -m 644 deployment/transport-platform-backend.service \
     /etc/systemd/system/transport-platform-backend.service
   sudo systemctl daemon-reload
   sudo systemctl start transport-platform-backend.service
   curl -fsS http://127.0.0.1:8082/api/actuator/health
   ```

   Skip `useradd` if the account already exists. Ensure any preexisting document
   files/subdirectories are readable and writable by this account. Starting the
   old JAR with the dedicated unit first establishes a healthy rollback point.
3. Configure the new verified-host secret and runtime variables, update the
   Transport vhost/certificate if needed, then run a manual `all` deployment
   from the latest `main`. Check API, login/refresh, scoped dispatch, uploads,
   password reset, Graph/Expo delivery and the published `/release.json`.

The legacy cross-application credential-copy, environment sync and local-password
bootstrap helpers now fail with a migration message. They no longer read another
application's `.env`, rotate secrets implicitly, or copy credentials from local
files to a remote host.

## Failure handling and recovery

Deployment artifacts stage in a private `~/.cache/transport-platform-deploy`
directory owned by the SSH deployment user. They do not rely on shared `/tmp`
permissions.

Backend activation retains the previous **healthy** JAR/environment/unit pair,
checks startup health and attempts restoration if the new release fails. It
reports failed rollback health rather than claiming recovery. Its environment
is root-owned and parsed by systemd, not a shell. Startup diagnostics redact
known runtime secret values. MySQL/Flyway changes are **not** rolled back;
snapshot before a migration that may be incompatible with the previous binary.

Frontend activation extracts a validated archive into a new release directory,
then changes the current symlink atomically. It verifies the exact public
release ID, SPA response and API health. Failed verification restores the
previous root when available. The proxy can serve the preceding release's
hashed assets for already-open tabs. The first legacy directory-to-symlink
conversion is a one-time cutover; subsequent changes are atomic.

Deployments of both applications are ordered backend then frontend. A partial
failure is a failed workflow, not a cross-application transaction: resolve it
and manually deploy `all` from latest `main` to reconcile. Change detection is
based on the current merge, not the last successful release. Do not redeploy an
old workflow run as an accidental code downgrade.

For direct CLI deployment, export the validated production settings and
`LIGHTSAIL_HOST`/`LIGHTSAIL_USER`, plus `SSH_KEY` and `SSH_KNOWN_HOSTS_FILE` paths.
Existing private key/verified-host files can be used without duplicating their
contents into Base64/known-host environment variables. Then use the entrypoints:

```bash
bash deployment/deploy-backend-aws.sh
bash deployment/deploy-frontend-aws.sh
bash deployment/deploy-aws.sh
```

These wrappers build/test before calling the same activation scripts as Actions;
there is no independent deployment implementation. Combined deployment builds
both artifacts before changing the host. Mobile app store publishing is separate
and is not copied from Bingo's Flutter/Dart workflows.

## Validation

Run `python3 -m unittest discover -s deployment/aws/tests -v` for change detection,
configuration validation, environment serialization, mocked SSH activation and
frontend rollback, whole-file importer validation, shell parsing and rendered
Nginx syntax (when Nginx/OpenSSL are installed). The deployment validation
workflow runs these checks on Ubuntu. These tests do not perform a production
release or provision infrastructure.

Local adaptation verification: the backend's full Maven verification passed
143 tests, including MySQL integration tests. Deployment validation covers
19 cases; the two deployment workflows also pass pinned actionlint 1.7.7.
Production SSH activation, certificate issuance and GitHub execution still
require the target host/configuration; no live release was performed during
this adaptation.

For the two email-delivered system administrator accounts, see [administrator bootstrap](aws/ADMIN_BOOTSTRAP.md).

### Backend restart limit

The backend unit permits **three total starts** (the initial attempt and at most two automatic retries), with a **60-second delay after failure**. Its start budget has no rolling expiry, so a broken release does not resume retrying later. After exhaustion, it stays failed until an operator resets it or a new deployment resets the budget. This also bounds subsequent process-failure restarts within that same budget.

Backend activation resets the counter once before starting a release, then allows up to ten minutes for health verification. It does not reset the counter during health polling. An unsuccessful rollback is explicitly stopped to prevent further restart logs. Privacy-maintenance failures continue to leave the backend stopped.

After correcting the underlying problem, an operator can grant a fresh budget manually:

```bash
sudo systemctl reset-failed transport-platform-backend.service
sudo systemctl start transport-platform-backend.service
```

The policy is installed by the next backend deployment. See the [systemd start-limit documentation](https://www.freedesktop.org/software/systemd/man/latest/systemd.unit.html#StartLimitIntervalSec=interval) for counter/reset semantics. Local verification covers the unit settings and activation order; a live server restart was not performed by this change.

### Recover frontend changes missed by a failed rollout

Automatic deployments select applications strictly from the merged PR file list: frontend-only changes deploy only frontend, backend-only changes deploy only backend, and changes affecting both deploy both. Live frontend availability does not expand a release to an unrelated application. After a failed rollout, manually dispatch the current `main` with `frontend` or `backend` to recover that application; use `all` only when both need recovery. Manual `auto` uses the latest commit diff. The standalone selector still offers an explicit `--frontend-release-url` recovery option for operator use, but merge-triggered deployments do not enable it.

A stale admin frontend can attempt subscription-plan requests without understanding the backend's mandatory authenticator enrollment. Deploy both current applications, reload the admin UI and sign in again. Production MFA enrollment defaults to required for platform, tenant, billing and compliance administrators. Unenrolled accounts can sign in to complete authenticator setup before accessing their workspace. Refresh uses its own cookie/mobile credential and browser-origin validation, without a stale access token or tenant header. Rejected restoration clears cached sessions; MFA/password setup denials return an actionable reason and trigger fresh sign-in. Ordinary permission-denied responses do not sign the user out.

MFA enrollment policy: production defaults to `APP_AUTH_REQUIRE_MFA_FOR_PRIVILEGED_ACCOUNTS=true`. An explicit `false` override permits optional enrollment; existing enrolled accounts retain MFA protection.


## Document scanner prerequisite

ClamAV scanning is optional for now and defaults to `APP_DOCUMENT_SCAN_ENABLED=false` in production and the deployment workflow. With scanning disabled, uploads and offline document encryption proceed without contacting ClamAV. File validation, tenant access controls, quotas and encryption remain active; malware detection is skipped. To re-enable scanning, set the GitHub Actions variable `APP_DOCUMENT_SCAN_ENABLED=true` and deploy.

Before enabling scanning, install and start ClamAV's `clamd` and its signature updater on the application host. Configure the daemon in `/etc/clamav/clamd.conf` with `TCPAddr 127.0.0.1`, `TCPSocket 3310`, `StreamMaxLength 11M` and `MaxFileSize 11M`. Enable `AlertExceedsMax yes` and `AlertEncrypted yes` so documents that cannot be inspected are rejected. Keep signature updates enabled. Size the host for both the JVM and the scanner's signature database; monitor their memory use.

The scanner port must remain loopback-only. The application streams uploads directly to ClamD, accepts only a complete clean verdict, and fails closed on timeout, scanner error or detection. Both systemd units check scanner availability before starting. A different local port can be set with `APP_DOCUMENT_SCAN_PORT`. Production validation accepts `true` or `false` for the scanning flag and rejects remote scanner hosts. When scanning is enabled, scanner errors still fail closed. See the [ClamD protocol documentation](https://docs.clamav.net/manual/Usage/ClamdProtocol.html).

When scanning is enabled, deployment checks the incoming release's scanner host and port before stopping the backend or replacing its files. Both systemd units repeat the same check at startup. When disabled, these checks succeed immediately without a scanner connection. The check requires a complete ClamD `PONG` response and reports a clear failure without a Python/Apport traceback.

If a release reports `Connection refused` before maintenance, inspect `sudo systemctl status clamav-daemon --no-pager` and `sudo journalctl -u clamav-daemon -n 80 --no-pager`. An installed daemon using only its Unix socket does not satisfy this prerequisite: configure the loopback TCP listener and limits above, ensure its signature database is available, and restart `clamav-daemon`. Then retry the deployment. To deploy without ClamAV, leave `APP_DOCUMENT_SCAN_ENABLED=false`. Never open the scanner port publicly.

For a release that already stopped the backend, repair the scanner and redeploy the corrected release. A failure in `ExecStartPre` means that invocation did not execute the maintenance Java command, but it does not establish whether earlier releases modified the database or encrypted files; do not infer that reverting the JAR is safe.

Offline privacy maintenance now protects existing document files before HTTP traffic starts. It scans legacy files when scanning is enabled and atomically replaces them with authenticated ciphertext bound to their tenant and driver. Back up the database, document directory and encryption keys together before release. Do not roll back to a release that cannot read encrypted document files. A rejected or unreadable legacy file stops maintenance for operator review; it is not silently discarded.

New uploads are encrypted before storage. Database rollback removes their files, and a scheduled cleanup removes unreferenced generated files older than 24 hours. Default per-company limits are 1 GiB of encrypted storage and 10,000 files; configure `APP_DRIVER_DOCUMENT_STORAGE_MAX_TENANT_BYTES` and `APP_DRIVER_DOCUMENT_STORAGE_MAX_TENANT_FILES` to change them. This storage implementation targets the current single-host deployment; multiple application hosts require shared protected storage or a storage-provider implementation.

## Recovery and operational monitoring

Overdue subscription balances restrict new operations without persisting an administrative suspension. Tenant and billing administrators retain read access to Platform Subscription invoices. Drivers retain access to assigned trips already in progress and their completion, notes and location updates; starting another trip is blocked. Paying the overdue balance restores operational authorization. Manual suspensions, cancellation and expired terms remain blocked. Existing administrative suspensions require an administrator to reactivate them after settlement.

Monitor `transport.email.failed`, `transport.recovery.email.failed`, `transport.collections.unresolved`, `transport.client.events`, existing tracking/export/push metrics, process availability, scanner availability, disk usage and certificate expiry. Nonzero terminal delivery or collection counts produce an operator-attention log entry. Wire those signals into the organization's monitoring system before production rollout; this repository does not contain monitoring-account credentials or a paging destination.

Recovery emails use encrypted durable jobs, expire with their tokens, discard superseded tokens and retry with committed leases. Notification emails use per-message committed claims and bounded provider calls outside database transactions. Email delivery is at least once: a provider accepting a message immediately before a process crash can still cause a duplicate on recovery.

Web builds archive source maps under `frontend/artifacts/source-maps/<release-id>` and exclude them from public assets. CI retains these as private artifacts for 30 days. Client crash diagnostics contain build IDs, error types, fingerprints and bounded frame locations, with no error messages, credentials or business payloads. Keep native release symbols with mobile releases; native crash ingestion requires a configured reporting service and is not simulated by JavaScript render boundaries.
