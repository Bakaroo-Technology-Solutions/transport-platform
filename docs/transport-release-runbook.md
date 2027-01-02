# Transport application release runbook

This runbook covers repeatable releases of the Spring Boot backend, the public website and admin frontend, and the Android and iOS applications. It is intended for the release owner, engineers maintaining CI, and the operator responsible for production recovery.

The companion [release parameter catalog](transport-release-parameters.md) lists required and optional GitHub secret/variable keys, exact code defaults, fixed runtime values, example configuration values, and mobile signing/publishing inputs. Use it when provisioning or changing release configuration.

The preferred operating model is a reviewed release candidate, automated validation and artifact creation, verified deployment, and controlled mobile promotion. Keep routine decisions in configuration and a release record. Reserve human intervention for approval, store review, and failures that cannot be safely retried.

**Repository baseline:** `4c4f736df2788c41168e0fa502c8aac5fc445f96`. **Reviewed:** December 6, 2026. Commands below run from the repository root unless stated otherwise. Host paths and URLs describe the configuration in this repository; verify the actual environment before a release.

## 1 Scope and system inventory

| Component | Source and output | Production destination |
| --- | --- | --- |
| Backend | `backend/`; executable JAR | Dedicated `transport` system user on the application host; systemd; loopback port 8082; `/api` context |
| Public website | `frontend/`; `dist/public` | `https://transport.bakaroo.com` through Nginx |
| Admin frontend | Same frontend build; `dist/admin` | `https://admin.transport.bakaroo.com` through Nginx |
| Android | `mobile/`; signed Android App Bundle for store distribution | Google Play; package `com.bakaroo.transport.app` |
| iOS | `mobile/`; signed device archive and exported distribution build | App Store Connect and TestFlight; bundle ID `com.bakaroo.transport.app` |
| Persistent data | MySQL, encrypted driver and vehicle documents, encryption keys | Database plus protected application-host storage and secret backups |

The public website and admin frontend are one deployment target. The existing workflow cannot independently release only the admin output. Both must be built, retained, verified, and recovered together.

Use `mobile/` as the shipping React Native application. Do not substitute the nested `mobile/btransport/` project or another application's deployment scripts. Driver, rider, and guardian accounts are mobile-only; use separate administrator accounts for web verification.

### Runtime locations

| Purpose | Location |
| --- | --- |
| Active backend artifact | `/opt/transport-platform/backend.jar` |
| Backend runtime environment | `/opt/transport-platform/.env` |
| Successful backend deployment ID | `/opt/transport-platform/release-id` |
| Retained healthy backend files | `backend.jar.previous`, `.env.previous`, and `service.previous` under `/opt/transport-platform` |
| Documents | `/opt/transport-platform/documents`, including driver and vehicle document subdirectories |
| Backend service | `transport-platform-backend.service` |
| Offline maintenance service | `transport-platform-privacy-maintenance.service` |
| Active web root | `/var/www/transport-platform` symlink |
| Previous web root | `/var/www/transport-platform.previous` symlink |
| Web release directories | `/var/www/transport-platform-releases/<deployment-id>` |
| Nginx configuration | `/etc/nginx/sites-available/transport-platform` |

## 2 Existing automation and remaining work

| Capability | Available now | Operational consequence |
| --- | --- | --- |
| Backend, web, and mobile unit checks | `.github/workflows/ci.yml` | Require successful PR checks before merge |
| API contract drift detection | CI compares generated web and mobile contracts | Commit both generated contracts with backend API changes |
| Deployment-script validation | `.github/workflows/validate-deployment.yml` | Tests configuration, selection, recovery, and proxy syntax |
| Selective production web and backend deployment | `.github/workflows/deploy.yml` | Runs when an in-repository PR merges into `main`, or by manual dispatch on `main` |
| Serialization | Workflow concurrency plus host activation lock | Releases queue; an in-flight release is not cancelled |
| Frontend activation and failure restoration | Existing activation and deployment scripts | Switches release symlink; verifies both sites; attempts previous-root restoration |
| Backend offline maintenance and readiness | Existing activation script | Stops the backend, runs maintenance, then checks startup; this is not a zero-downtime release |
| Native Android and iOS compilation | `.github/workflows/mobile-native.yml` | Android compiles an App Bundle with an ephemeral test key for Play Store build compatibility; iOS targets a simulator; neither build is uploaded or published |
| Signed Android store bundle | `playstoreBuild.sh <build-number>` | Builds an AAB and checksum; does not upload or publish it |
| iOS App Store archive and submission | No dedicated store release workflow checked in | Requires a distribution build and submission process |
| Staging promotion, backup gates, mobile store upload, unified release record | Not integrated into one workflow | Implement the coordinator described in section 12 before treating a full release as unattended |

A successful existing deployment workflow does not mean the mobile apps were released. Its `all` target means **backend plus public and admin frontend only**. Direct pushes to `main` do not trigger that deployment workflow. A workflow-file-only or mobile-only merge can select no deployable applications.

Existing deployment jobs rebuild from source; they do not promote an immutable artifact previously tested in staging. PR CI is separate from production deployment, and the deployment workflow has no explicit dependency on the CI workflow. Branch protection must enforce the checks; it is not configured by these scripts.

## 3 Ownership and release rules

Assign one release owner and one recovery operator. One person may hold both roles for a small release, but record who will monitor the deployment and who can restore service. Store publisher credentials should be available to automation rather than requiring the owner to sign in repeatedly.

| Decision | Rule |
| --- | --- |
| Candidate identity | Record a full commit SHA; never identify a candidate only as “latest” |
| Production merge | Merging an eligible PR into `main` can immediately deploy selected server applications; finish pre-release requirements first |
| Mixed component changes | Deploy a backward-compatible backend before clients that require it |
| App compatibility | Keep the current production mobile version working while the new version is reviewed and adopted |
| Database change | Review migrations and document whether the previous binary can read the resulting schema and files |
| Approval | Close all P0 findings; resolve or explicitly accept P1 findings under the production-readiness checklist |
| Failed release | Stop promotion; retain evidence; recover deliberately rather than blindly rerunning an old workflow |
| Store version | Every newly uploaded build needs an appropriate unused build identifier; allocate centrally |

Use [the readiness checklist](production-readiness-checklist.md) for release approval, but reconcile its older role scenarios with the current product: mobile travel is assignment-based; do not introduce public ride-request flows merely to satisfy a legacy checklist item.

## 4 One time setup

### Repository and CI

1. Configure protected `main`: reviewed PRs, required backend/frontend/mobile CI checks, and applicable deployment/native validation checks. Conditional workflows need branch-protection rules that do not leave unrelated PRs waiting forever for checks that never run.
2. Restrict production workflow dispatch and secret administration to release maintainers.
3. Pin the intended toolchain and record runner images. Current CI uses Java 25 for backend, Java 17 for Android, Node 22, Ubuntu for server/Android checks, and macOS for iOS compilation. Backend integration tests need Docker for disposable MySQL containers.
4. Install hooks for a fresh checkout:

   ```bash
   node scripts/install-git-hooks.mjs
   ```

5. Configure private artifact retention, a release-evidence destination, and the alert recipient. Existing CI retains web source maps for 30 days; production artifact and recovery retention need an explicit policy.

### Server and database

Complete [deployment setup](../deployment/README.md) before the first routine release. The host needs Java 25, systemd, Nginx, verified HTTPS for both hostnames, a dedicated Transport service identity, private database connectivity, and the configured RDS truststore. Preserve isolation from other applications on shared infrastructure.

Provision the deployment account's noninteractive SSH and sudo permissions for the reviewed scripts. Verify SSH host fingerprints independently. Do not use unverified `ssh-keyscan` output as the trust decision. Keep the database private and do not expose the loopback application or scanner ports publicly.

Enable scheduled database and encrypted-document backups, protect key backups, and rehearse a combined restore. A server snapshot alone may not include an external database. A database snapshot alone does not contain document files or decryption keys. Set RPO and RTO with the service owner; measure recovery time in a rehearsal.

### Production configuration

Use [the configuration example](../deployment/aws/github-actions.env.example) as a list of setting names and [the validator](../deployment/aws/production_config.py) as the executable authority. Import a completed private file through:

```bash
GH_REPO=owner/transport-platform \
  bash deployment/aws/bootstrap-github-actions-config.sh deployment/aws/github-actions.env
```

Replace `owner/transport-platform` with the repository identifier. The file contains literal values and must not be sourced as shell code. Keep it ignored by Git. Empty optional entries do not delete previously stored repository settings; remove obsolete settings explicitly.

| Group | Required operational configuration |
| --- | --- |
| SSH | Host/user, deployment private key, verified known-host entries |
| Database | Host, port, Transport database identity, password |
| Authentication | JWT signing secret and persistent MFA encryption key |
| Privacy | Encryption keyring, active key ID, lookup key; independent key material |
| Domains | Public and admin origins, matching CORS and recovery-link URLs |
| Email | Enabled Microsoft Graph provider, sender, tenant/client IDs, client secret |
| Push | Enabled Expo provider, native push credentials, project identity, optional Expo access token as required by the account |
| Maps | Referrer-restricted browser key and native Maps configuration where used |
| Document scanning | Optional ClamAV, loopback TCP listener, signatures, limits, and capacity when enabled |

The production validator requires enabled real email and push delivery. Workflow fallback values such as disabled/logging delivery do **not** make a complete production configuration. Run validation before the release rather than discovering missing credentials after merge.

Privileged MFA defaults differ between the workflow/parser and the example file. Record and explicitly configure the approved policy; do not inherit an incidental default. Keep MFA and privacy keys stable across releases. Retain old decrypt keys when rotating the active key; do not replace the entire keyring or generate new keys on every build.

If ClamAV is enabled, validate the configured loopback port before deployment. The application and service preflight fail closed on scanner errors. Scanning is optional, but changing the approved scanning policy is a configuration decision, not an automatic workaround for a failed release.

### Mobile distribution

Provision Play Console and App Store Connect records for the existing application IDs. Securely retain the Android upload key, Apple distribution credentials/provisioning, push credentials, and store API credentials. Use separate credentials for CI test builds and store uploads. Keep secrets out of `EXPO_PUBLIC_*`, screenshots, release notes, and build logs.

The repository has an Expo project identity but no checked-in `mobile/eas.json`; do not assume EAS Build, EAS Submit, or over-the-air JavaScript updates are configured. Choose and implement a store pipeline explicitly. Existing physical-device installation uses development signing and is not proof of App Store distribution readiness.

## 5 Prepare a release candidate

Open a release PR with the release record from section 14 completed far enough to approve the change. Identify application changes, configuration changes, Flyway changes, document-format changes, and native permission/dependency changes separately.

1. Review the diff, release notes, supported client versions, feature activation plan, and recovery path.
2. Run all applicable checks and attach their run IDs.
3. Verify any schema migration on a representative sanitized database and on an empty database. Do not rewrite a previously applied Flyway migration.
4. Test current store clients against the candidate backend. Add new fields compatibly; defer removal of old fields or behavior until supported clients no longer depend on them.
5. Confirm backup completion and recovery ownership before a backend deployment that can perform maintenance.
6. Prepare synthetic role accounts and data. Keep credentials in a secret store. Do not copy demonstration passwords from repository documents into release evidence.
7. Confirm that app-store metadata, privacy declarations, account deletion, background location explanations, screenshots, and support URLs match the actual binary. The current [store review notes](app-store-review.md) identify legal documents awaiting counsel approval; resolve that release gate before production submission.

### Repeatable local checks

Run each block from the repository root. A failed command blocks the next release step. These commands validate/build locally; they do not deploy.

```bash
# Backend and API guard
node --test scripts/check-api-contracts.test.mjs
(cd backend && mvn -B clean verify)
node scripts/generate-api-types.mjs backend/target/api-contracts.json
git diff --exit-code -- frontend/src/shared/api/generated mobile/src/api/generated
```

When changing backend Java API records, enums, dependencies, or schema generation, first regenerate and commit both clients with:

```bash
node scripts/sync-api-contracts.mjs --clean
```

Do not hand-edit generated contracts or remove drift checks. The drift check above assumes the intended generated changes have already been committed.

```bash
# Public and admin frontend
(cd frontend && npm ci && npm audit --audit-level=high && npm test && npm run typecheck && npm run build)

# Mobile JavaScript and native configuration checks
(cd mobile && npm ci && npm run typecheck && npm run lint && npm run security:patch-check && npm audit --audit-level=high && npm run test:ci)
(cd mobile && node --test plugins/withOptionalAndroidHardware.test.cjs)

# Deployment and iOS helper checks
python3 -m unittest discover -s deployment/aws/tests -v
python3 -m unittest discover -s mobile/scripts/tests
```

CI additionally scans backend production dependencies through `scripts/check-maven-vulnerabilities.py`. Review that gate and the native compilation workflow results. Deployment tests that exercise proxy syntax need Nginx/OpenSSL; a skipped local test is not equivalent to the Ubuntu validation job passing.

## 6 Release backend and frontend with existing automation

### Normal merge driven release

After approval, merge the eligible in-repository PR into `main`. The deployment workflow checks out the merge release and selects affected applications from the PR file list. It includes renamed/deleted paths, and conservatively selects both server targets for a potentially truncated large file list.

Selection follows these rules:

| Change | Normal deployment selection |
| --- | --- |
| Backend source or backend activation/service/truststore | Backend |
| Frontend source or frontend activation/proxy | Public and admin frontend |
| Shared deployment configuration | Usually both; inspect selector output |
| Mobile source only | No server deployment |
| Documentation/deployment tests only | No server deployment |
| Workflow YAML only | No application deployment |

Watch the specific workflow run for the approved merge SHA. Deployment rebuilds and validates all selected applications before SSH activation. If both are selected, the order is backend then frontend. A partial failure is not a transaction across both components.

### Deliberate manual deployment

Use an explicit target for recovery or coordinated server releases. With authenticated GitHub CLI:

```bash
gh workflow run deploy.yml --ref main -f target=all
gh run list --workflow deploy.yml --branch main --limit 10
```

Identify the run associated with this dispatch and its exact head SHA, then:

```bash
: "${RELEASE_RUN_ID:?Set the verified GitHub Actions run ID}"
gh run watch "$RELEASE_RUN_ID" --exit-status
```

Use `target=frontend` or `target=backend` when only that application needs deployment. Manual `auto` uses the latest commit's first-parent diff; it does not reconcile every previously failed change. Freeze merges during a coordinated manual release, verify the dispatched SHA, and record what actually ran. The workflow does not accept an arbitrary SHA input and rejects non-`main` dispatches.

Do not rerun an old deployment merely to retry infrastructure: its checkout can redeploy old code. Prefer a fresh dispatch of the intended current `main`, after checking schema and client compatibility. A future immutable-artifact coordinator should make the approved SHA an explicit input.

### Backend activation details

The script verifies the packaged privacy-maintenance classes and prints the JAR SHA-256 before upload. It obtains the host lock, checks for maintenance already running, validates Java/scanner/truststore prerequisites, and retains the previous healthy artifact/environment/service when available.

It then stops the backend, verifies port 8082 is not owned by an unexpected listener, installs the incoming files, and runs offline privacy maintenance. Only after maintenance succeeds does it start HTTP/background processing. Startup checks both health and readiness and allows up to ten minutes for a healthy result.

**Once offline maintenance has started, the activation script deliberately disables automatic JAR rollback.** A failed release at this point leaves the backend stopped and requires a corrected compatible release or a coordinated restore. This applies even if the operator cannot yet prove that the maintenance changed data. Do not repeatedly restart or downgrade the JAR to bypass it.

The service permits three total starts per reset, separated by 60 seconds after failure. A broken release does not retry forever. Reset the budget only after diagnosis and correction, or let a new deployment reset it once. Maintenance has an unbounded systemd startup timeout while the GitHub deployment job is bounded at 45 minutes; if Actions/SSH times out, inspect the maintenance unit before starting another deployment.

### Frontend activation details

The script validates the archive, creates a new release directory, and atomically replaces the active symlink. It also installs the reviewed Nginx template, validates it, and reloads Nginx. Initial certificate issuance and hostname setup remain a separate prerequisite.

Public verification checks release IDs from both domains, the public root, admin login route, and backend health. If verification fails, restoration attempts to restore the prior web root and proxy configuration without undoing a different release activated by another operator. First deployment without a prior healthy release has no automatic recovery target.

The proxy retains access to the previous release's hashed assets for already-open tabs. Keep both active and previous release directories during cleanup.

## 7 Release Android with the existing bundle builder

The Play build command builds an AAB; uploading, track selection, review, and rollout are separate activities today.

1. Allocate an unused positive build number greater than the latest uploaded Play version code. The script validates positive integer syntax but does not query Play to reserve a number. Use a central allocation record and serialize builds to prevent collisions.
2. Set `expo.android.versionCode` in `mobile/app.json` to the reserved build number, update `expo.version` when appropriate, and commit these values in the candidate before prebuild. Keep the app ID unchanged. Pass the same reserved number to the bundle builder: its `-PtransportVersionCode` argument has no checked-in native-generation consumer.
3. Use a clean build workspace with no `mobile/.env` unless explicitly reviewed for this release; sourced helpers can overwrite exported CI inputs with that file. Install dependencies, generate the native project, and provide the production push/Maps configuration. The bundle script assumes `mobile/android` exists; it does not run `npm ci` or Expo prebuild itself.
4. Restore the approved upload key through the secret manager. Export these names without printing their values:

   ```text
   TRANSPORT_UPLOAD_STORE_FILE
   TRANSPORT_UPLOAD_STORE_PASSWORD
   TRANSPORT_UPLOAD_KEY_ALIAS
   TRANSPORT_UPLOAD_KEY_PASSWORD
   ```

5. If `mobile/android/key.properties` already exists, the script uses it rather than recreating it from those variables. Confirm it references the approved upload key and is not a stale local or CI test configuration. Keep it private and out of Git.
6. Build in a prepared environment:

   ```bash
   : "${RELEASE_ID:?Set the approved release identifier}"
   : "${RELEASE_BUILD_NUMBER:?Set the reserved Android version code}"
   export RELEASE_ID RELEASE_BUILD_NUMBER
   node -e 'const a=require("./mobile/app.json"); if(a.expo.android.versionCode !== Number(process.env.RELEASE_BUILD_NUMBER)) throw new Error("Commit the reserved expo.android.versionCode before prebuild")'
   (cd mobile && npm ci)
   (cd mobile && EXPO_PUBLIC_API_BASE_URL=https://transport.bakaroo.com/api npx expo prebuild --platform android --no-install)
   APP_RELEASE_ID="$RELEASE_ID" bash playstoreBuild.sh "$RELEASE_BUILD_NUMBER"
   ```

   The API URL defaults to production HTTPS and is checked for health. `AWS_API_BASE_URL` can deliberately override it with another HTTPS endpoint. Do not mistake a staging-endpoint bundle for the production bundle. Export the native push/Maps configuration consistently before prebuild and bundling.

7. Retain `mobile/artifacts/transport-platform-playstore-<build-number>.aab` and its `.sha256` file. Verify the checksum and upload-certificate identity, inspect the resolved version/package/API endpoint, and retain dependency/toolchain metadata. The current script builds `arm64-v8a`; confirm the supported device coverage before release.
   Use the approved Bundletool JAR to inspect the built bundle, for example `java -jar "$BUNDLETOOL_JAR" dump manifest --bundle="mobile/artifacts/transport-platform-playstore-${RELEASE_BUILD_NUMBER}.aab" --xpath='/manifest/@android:versionCode'`. Require the reported code to equal the reserved `RELEASE_BUILD_NUMBER`; stop before upload on any mismatch.

8. Upload the signed AAB to the intended Play testing track, wait for processing, and verify installation and update from the store. Promote that production-configured build after verification rather than rebuilding it for each track.
9. Review store findings, release notes, declarations, and target-API requirements, then submit and roll out according to the approved release record.

Do not distribute the native CI artifact, an emulator APK, or a debug-signed device smoke build. `localReleaseInstall.sh` installs production-configured builds on discovered devices; it is not a store publication command and can target multiple connected devices.

## 8 Release iOS through a distribution pipeline

The repository's native iOS workflow compiles a Release build for the simulator and verifies Keychain entitlements. That build cannot be uploaded as the device distribution artifact. The device-install helper uses automatic development signing; it is also not an App Store archive workflow.

Until a distribution lane is implemented, the release owner must use the organization's configured Xcode/App Store Connect distribution process:

1. Check out the same approved source SHA. Set the intended user-visible version, an unused iOS build number, production HTTPS API URL, release ID, team, and push/Maps configuration before native generation and compilation. `APP_RELEASE_ID` is supported; an automatic iOS build-number allocator is not implemented in `app.config.js`.
2. Run `npm ci` and Expo prebuild from `mobile/`, then install CocoaPods dependencies with the approved toolchain. Pin runner/Xcode and dependency versions in the eventual release lane.
3. Create a **generic iOS device archive**, using workspace `ios/TransportPlatform.xcworkspace`, scheme `TransportPlatform`, and Release configuration. Do not use `iphonesimulator` for the distribution archive.
4. Resolve distribution signing/provisioning and export using the current App Store Connect distribution settings supported by the pinned Xcode. Validate bundle ID, version/build number, entitlements, privacy declarations, embedded API endpoint, background location configuration, and push environment.
5. Upload through a supported Apple distribution tool or authenticated submission automation. Wait for processing before expecting the build in App Store Connect. See [Apple upload guidance](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds).
6. Distribute to TestFlight testers, install the exact uploaded build on physical devices, and run the smoke matrix. Simulator success does not establish push delivery or real background tracking behavior.
7. Associate the processed build with the App Store version, complete metadata/compliance/review access, submit for review, and release after approval according to the approved rollout plan.
8. Retain the archive, exported distribution artifact, checksums, matching dSYMs, build logs, processed build ID, and TestFlight/review evidence privately.

### iOS archive and export command pattern

Use this pattern only after configuring approved distribution credentials, an absolute path to the reviewed export-options plist, and the version/build number in the native configuration. It creates artifacts; it does not submit a store release. The export-options file must match the pinned Xcode version, team, app identity, and distribution profiles. Keep signing authorization noninteractive on the controlled macOS runner.

```bash
: "${EXPO_APPLE_TEAM_ID:?Set the approved Apple team}"
: "${IOS_EXPORT_OPTIONS_PLIST:?Set the absolute path to reviewed export options}"
: "${RELEASE_ID:?Set the approved release identifier}"
(
  cd mobile
  npm ci
  export EXPO_PUBLIC_API_BASE_URL=https://transport.bakaroo.com/api
  export APP_RELEASE_ID="$RELEASE_ID"
  export NODE_ENV=production
  export EXPO_PUBLIC_SIMULATOR_SESSION_STORAGE=false
  npx expo prebuild --platform ios --no-install
  (cd ios && pod install)
  mkdir -p .build/store
  xcodebuild -workspace ios/TransportPlatform.xcworkspace \
    -scheme TransportPlatform -configuration Release -sdk iphoneos \
    -destination 'generic/platform=iOS' \
    -archivePath "$PWD/.build/store/TransportPlatform.xcarchive" \
    DEVELOPMENT_TEAM="$EXPO_APPLE_TEAM_ID" archive
  xcodebuild -exportArchive \
    -archivePath "$PWD/.build/store/TransportPlatform.xcarchive" \
    -exportPath "$PWD/.build/store/export" \
    -exportOptionsPlist "$IOS_EXPORT_OPTIONS_PLIST"
)
```

Inspect the exported artifact before upload. Configure the selected upload tool with store API authentication as a separate controlled step; do not reuse simulator ad-hoc identities or put signing passwords on command lines. The eventual coordinator should perform this sequence and retain its outputs automatically.

Store processing, reviewer requests, and account agreements can delay publication independently of CI success. Track `uploaded`, `processed`, `tested`, `submitted`, `approved`, and `released` as distinct states. Do not write a completion record when only an upload succeeded.

## 9 Verification and release acceptance

### Automated server checks

Run these against the deployed environment after the workflow finishes. HTTP success alone is insufficient for JSON health checks or release identity.

```bash
curl -fsS https://transport.bakaroo.com/api/actuator/health \
  | python3 -c 'import json,sys; assert json.load(sys.stdin)["status"] == "UP"'
curl -fsS https://admin.transport.bakaroo.com/api/actuator/health \
  | python3 -c 'import json,sys; assert json.load(sys.stdin)["status"] == "UP"'
curl -fsS https://transport.bakaroo.com/release.json
curl -fsS https://admin.transport.bakaroo.com/release.json
curl -fsS https://transport.bakaroo.com/ -o /dev/null
curl -fsS https://admin.transport.bakaroo.com/login -o /dev/null
```

Compare both frontend release IDs with the deployment ID printed by the **frontend** run. For a backend-only release, existing frontend IDs are expected to remain unchanged. Confirm the backend ID separately through the protected host release file, service state, and readiness. Do not assume a public backend build-info endpoint exists.

Retrieve a referenced JavaScript asset from each site's actual HTML and verify it is a JavaScript response rather than SPA fallback HTML. Test a direct admin deep link and browser reload. Nginx `/health` checks routing; it does not prove that application assets or the backend work.

### Role and device smoke matrix

Use synthetic accounts in a test tenant, sandboxed delivery/financial flows where available, and no real customer charges. Automate these scenarios in staging first; production smoke tests should be read-only except explicitly authorized synthetic checks.

| Surface | Minimum acceptance evidence |
| --- | --- |
| Public website | Root, privacy/terms/support routes, asset load, no admin bundle served as the public entry |
| Admin login | Login, required MFA enrollment/challenge, legal consent, refresh, sign-out, expired-session recovery |
| Platform administration | Authorized tenant/plan visibility and denied cross-tenant access |
| Tenant operations | Assigned drivers/riders/vehicles/routes/trips visible to the correct staff role; unauthorized actions denied |
| Billing | Correct invoice/payment totals and currency; no duplicate mutation on retry; truthful initial-load versus cached-refresh failures |
| Compliance | Scoped document visibility, upload validation/encryption, review state, and scanner behavior when enabled |
| Driver mobile | Assigned travel, valid lifecycle changes, document submission, offline queue/reconnect/conflict handling, notifications |
| Rider and guardian mobile | Assigned trips, permitted tracking, linked-rider isolation, arrival review where applicable, billing/support |
| Mobile presentation | Small and large iOS/Android phones, dark/light mode, larger text, keyboard behavior, stable home loading and screen transitions |
| Real-device services | Push delivery/deep links, denial of permissions, location foreground/background behavior, stop after trip completion/sign-out |
| Upgrade path | Install previous store build, retain session/data through upgrade, verify secure storage and offline queued actions |

Use current and proposed clients against the candidate API. Run money-impacting or trip-state mutation scenarios only in an approved test environment. Record exact binary IDs with the evidence; a screenshot of a different installed app or an older binary does not validate this release.

### Monitoring window

Before rollout, record the observation window, acceptable baseline, and stop thresholds for API errors/latency, login failures, database health, crashes/ANRs, queued trip actions, tracking freshness, and email/push failure rates. Thresholds must be explicit in the release record; do not invent a passing threshold after seeing results.

Monitor `transport.email.failed`, `transport.recovery.email.failed`, `transport.collections.unresolved`, `transport.client.events`, and tracking/export/push signals. Include service state, disk space, certificate expiry, document/scanner health, and dependency availability. Configure an actual alert destination; repository logs alone do not page an operator.

Only close the release after the selected server components and the required store states are verified. Record independently delayed mobile publication rather than describing the entire platform as released.

## 10 Recovery and rollback

### Stop conditions

Stop further rollout for tenant-data leakage, wrong production endpoint, unexpected destructive migration, failed readiness, failed core login/trip/billing flow, or breached monitoring thresholds. Preserve logs and artifact IDs without publishing secrets or personal data.

| Failure | Immediate action | Recovery path |
| --- | --- | --- |
| Validation/build/test failure | Do not deploy/upload | Fix the candidate and rerun the failed gate |
| SSH/trust/configuration preflight | Preserve the healthy service | Correct credentials/trust/configuration; dispatch the intended current release |
| Backend failure before maintenance | Inspect activation output | Automatic restoration is attempted only when a healthy previous artifact/environment/unit exists |
| Maintenance started or failed | Keep backend stopped; inspect maintenance state | Forward fix, or restore a coordinated database/documents/key/configuration/artifact set |
| Backend healthy but public HTTPS check fails | Diagnose routing/TLS and release state | Do not assume the activation script rolled back; its host activation may already have succeeded |
| Frontend activation/verification failure | Verify which root and proxy are active | Existing scripts attempt restoration; manually validate identity, assets, API, and both domains afterward |
| Backend succeeded but frontend failed | Stop client promotion | Recover frontend explicitly; deploy both only if both need reconciliation |
| Store processing/review failure | Leave existing production client supported | Correct metadata or produce a new build as appropriate; do not make backend changes depend on immediate store approval |
| Mobile runtime regression | Halt further rollout where supported | Retain compatible backend behavior; issue a corrected build with a new build identifier |

For Google Play staged updates, halt or resume the rollout using the console/API and confirm the actual track state. Halting distribution does not remove a binary already installed on a user's phone. See [Google staged rollout guidance](https://support.google.com/googleplay/android-developer/answer/6346149). Store rollback is not an atomic fleet-wide downgrade.

### Protected host diagnosis

Run on the Transport host using the authorized account. Logs can contain operational data; keep them private and use the repository's sanitization workflow when collecting an incident bundle.

```bash
sudo systemctl status transport-platform-backend.service --no-pager
sudo systemctl status transport-platform-privacy-maintenance.service --no-pager
sudo journalctl -u transport-platform-privacy-maintenance.service -n 100 --no-pager
sudo journalctl -u transport-platform-backend.service -n 100 --no-pager
sudo cat /opt/transport-platform/release-id
readlink -f /var/www/transport-platform
readlink -f /var/www/transport-platform.previous
sudo nginx -t
curl -fsS http://127.0.0.1:8082/api/actuator/health/readiness
```

If an earlier attempt timed out, confirm the maintenance service is no longer active before another deployment. Never run two maintenance processes against the same database or replace their JAR/environment underneath a running process.

After correcting a start failure and confirming data compatibility, an operator can reset the start budget:

```bash
sudo systemctl reset-failed transport-platform-backend.service
sudo systemctl start transport-platform-backend.service
```

This is not a substitute for repairing maintenance failures. Do not reset repeatedly to create an unbounded crash loop.

### Coordinated data recovery

1. Stop promotion and put affected operations into the approved outage/maintenance procedure. Quiesce application writers before taking/restoring a consistent data set; include any separately running maintenance process in that decision.
2. Identify the matching database recovery point, encrypted document backup, privacy/MFA keys, runtime configuration, and compatible backend artifact. Confirm their identifiers before restoring anything.
3. Obtain the incident owner's approval for the recovery point and possible data loss. Preserve post-backup evidence needed to reconcile trips, payments, notifications, and offline actions.
4. Restore into an isolated recovery environment first when possible, validate integrity/decryption and schema compatibility, and then perform the approved production cutover.
5. Verify server readiness, role isolation, document reads, financial reconciliation, and client compatibility before reopening writes.
6. Reconcile queued mobile actions and provider delivery records. Do not assume restoring a database reverses an email, push notification, or external financial effect already sent.

There is no universally safe one-command database rollback. Do not restore only `.jar.previous`, remove Flyway history, discard encrypted files, or rotate away keys to make a failed deployment start.

## 11 Emergency release procedure

Use the same gates for a hotfix, with a narrowed affected-component scope and an explicit release owner. Document the incident, SHA, tests, compatibility, and recovery decision. Avoid mixing unrelated changes into the fix.

For a server hotfix, merge the approved PR or dispatch the intended current `main` with the explicit target. Recheck prior failed deployments so selective detection does not leave an older missed frontend change unresolved. For a mobile hotfix, allocate new build identifiers, retain API compatibility, upload through the normal store mechanism, and halt the affected rollout where available.

Do not bypass tenant authorization, secure storage, privacy maintenance, drift checks, signing, or health checks to accelerate a release. Recovery can require an outage; record it rather than claiming zero downtime.

## 12 Automation design for minimal manual work

**This section specifies work to implement. It is not a checked-in executable release workflow.** Continue using sections 5 through 11 until each capability has been implemented and validated.

### Coordinator inputs and state

Add a single release coordinator with validated inputs: approved commit SHA, release version, selected components, environment, API endpoint, mobile build numbers, store testing track, and production promotion decision. Reject dirty/uncommitted source, unapproved refs, duplicate build identifiers, unsupported endpoints, or conflicting release ownership.

The coordinator should write a machine-readable release manifest and progress through these persisted states:

```text
planned -> validated -> built -> staging verified -> approved
        -> server deployed -> store testing verified -> submitted
        -> available -> observation complete
```

Store per-component states as well; an iOS review delay must not erase a successful backend release or falsely mark Android as complete.

### Proposed job sequence

| Job | Automated responsibility | Gate and retained evidence |
| --- | --- | --- |
| Plan | Validate SHA, scope, versions, configuration names, migration policy, compatibility | Release manifest and change summary |
| Validate | Existing CI, deployment tests, contract drift, native compilation and security checks | Test/security reports with approved SHA |
| Build | Build server artifacts and properly signed mobile distribution artifacts in isolated runners | Checksums, signing identities, resolved configuration, source maps and symbols |
| Verify staging | Deploy to isolated staging; run synthetic role/upgrade/offline tests | Machine-readable smoke results and screenshots tied to binaries |
| Protect data | Create/verify coordinated backup evidence; validate restore compatibility | Backup IDs, key-version references, completed status and recovery plan |
| Approve | Enforce production environment policy | One recorded release decision when required |
| Deploy server | Activate compatible backend, then public/admin frontend; verify identities and readiness | Deployment IDs, service and HTTP results |
| Distribute testing | Upload production-configured builds to Play testing and TestFlight | Store build IDs, processing state and physical-device results |
| Promote | Submit approved builds and promote using supported store APIs | Track/version/review state; no automatic success on upload alone |
| Observe and close | Evaluate defined metrics, publish evidence summary, retain recovery artifacts | Acceptance decision or incident/recovery link |

Staging and production require different endpoint/configuration payloads. A mobile binary embedding the staging endpoint cannot become a production binary merely by moving it to another store track. Test a production-configured candidate through store testing before production promotion. Reuse the same artifact within an environment; rebuild only when source or embedded configuration changes, and record a new hash/build identity.

### Required repository changes

1. Refactor build and activation into reusable workflows so the coordinator deploys approved artifacts rather than silently rebuilding source after approval. Preserve the existing activation safeguards and host lock.
2. Replace or gate the existing merge-triggered production deployment before introducing a coordinator. Otherwise a merge can bypass staging/approval or trigger duplicate deployments. Document the new trigger policy in the same change.
3. Add staging infrastructure/configuration and protected secrets. Do not point synthetic destructive tests at production by default.
4. Add automated backup creation/completion checks and a demonstrated restore path for database, documents, and keys. Capture evidence before server activation begins.
5. Add a signed Android upload lane and an iOS archive/export/upload lane. Choose a pinned tool such as Fastlane or an explicitly configured managed build/submission service; neither is assumed installed/configured here.
6. Allocate version/build numbers centrally and make retries safe. Persist store upload IDs so a retry checks processing status rather than blindly uploading the same build again.
7. Add reusable browser/device smoke automation for role journeys, cached-versus-initial failures, permission denial, background location, offline queues, and previous-build upgrade.
8. Retain immutable JAR/web archives, AAB/IPA, manifests, private symbols/maps, checksums, and reports under one release identity. Encrypt credentials and sensitive recovery bundles; never publish `.env` files as ordinary CI artifacts.
9. Add event-driven alerts and bounded retries. Retry transient network/processing errors with backoff; do not retry schema maintenance, rejected store policy, wrong signing, or failed verification without diagnosis.
10. Add scheduled credential/certificate expiry checks, backup restore exercises, and retention cleanup that preserves active/previous releases.

### Security and idempotency requirements

Use least-privilege service accounts, protected environment secrets, ephemeral credential files, trusted SSH hosts, and cleanup even on failure. Serialize production mutations in CI and on the host. Scope store permissions to the intended app and track where supported. Keep production signing material unavailable to untrusted PR jobs.

A retry must first inspect completed stage IDs. Never reuse an existing frontend deployment directory ID for a new activation; existing activation refuses it. Allocate a fresh deployment attempt ID while preserving the same source SHA and artifact checksum. Resume store processing/promotion by its recorded build/track identity. Do not retry a completed financial or trip mutation without its idempotency protection.

## 13 Routine operator checklist

### Before merge or dispatch

- [ ] Release owner, recovery operator, approved SHA, selected components, and versions recorded.
- [ ] Required checks passed on the candidate; branch protection enforces them.
- [ ] API compatibility with current mobile clients verified.
- [ ] Schema/document changes reviewed; backup and recovery point confirmed before backend maintenance.
- [ ] Production configuration validated, including real email/push, keys, domains, and scanner policy.
- [ ] Store identifiers and signing identities verified; unused build numbers allocated if mobile is selected.
- [ ] Legal/store submission requirements and applicable P0/P1 decisions complete.

### During execution

- [ ] Correct merge/dispatch run and SHA identified; no competing manual activation.
- [ ] Backend maintenance completed before HTTP startup; readiness passed.
- [ ] Both web domains, their release IDs, assets, and deep links verified if frontend was selected.
- [ ] Mobile artifacts uploaded only through the intended app/track; processing and physical-device tests completed.
- [ ] Failed steps stopped promotion and produced an actionable incident record.

### After release

- [ ] Store submission/availability recorded separately for Android and iOS.
- [ ] Observation thresholds passed for the agreed window.
- [ ] Release record, hashes, backups, symbols/maps, logs and approvals retained privately as appropriate.
- [ ] Remaining compatibility window, accepted issues, and follow-up owners recorded.
- [ ] Recovery targets retained; temporary credentials/files cleaned up without deleting required keys or artifacts.

## 14 Release record template

Copy this section into the release PR or an approved release-record system. Refer to secrets by identifier/version only.

```yaml
release:
  version: "<user-visible release version>"
  approved_sha: "<40-character commit SHA>"
  owner: "<release owner>"
  recovery_operator: "<operator>"
  started_at_utc: "<timestamp>"
  components: [backend, frontend, android, ios]
  change_summary: "<changes and user impact>"
  environment: production
  public_url: "https://transport.bakaroo.com"
  admin_url: "https://admin.transport.bakaroo.com"
  api_url: "https://transport.bakaroo.com/api"
  compatibility:
    oldest_supported_mobile_builds: "<Android and iOS builds>"
    schema_changes: "<migration IDs or none>"
    document_format_changes: "<details or none>"
    previous_binary_compatible: "<yes or no with reason>"
  evidence:
    ci_runs: []
    native_validation_run: "<run URL or not applicable>"
    staging_smoke: "<report or approved current-process exception>"
    database_backup_id: "<ID>"
    document_backup_id: "<ID>"
    key_backup_reference: "<protected reference and key versions>"
    restore_rehearsal: "<evidence reference>"
  deployments:
    backend: {run_url: "", deployment_id: "", sha256: "", state: "planned"}
    frontend: {run_url: "", deployment_id: "", archive_sha256: "", state: "planned"}
    android: {version_code: "", aab_sha256: "", store_build_id: "", track: "", state: "planned"}
    ios: {build_number: "", artifact_sha256: "", store_build_id: "", state: "planned"}
  observation:
    duration: "<agreed window>"
    stop_thresholds: "<explicit errors latency crashes tracking and delivery thresholds>"
    evidence: "<dashboard or report>"
  recovery_plan: "<forward fix or approved coordinated restore>"
  approval: "<decision actor timestamp>"
  accepted_risks: []
  incident_links: []
  completion: "<per-component outcome and completion timestamp>"
```

Do not embed credentials, private keys, reset links, customer screenshots, or personal trip details in this record. Set components not selected to `not applicable` rather than implying they were released.

## 15 Source references

Maintain this runbook with changes to the following executable sources:

- [CI checks](../.github/workflows/ci.yml), [production deployment](../.github/workflows/deploy.yml), [native compilation](../.github/workflows/mobile-native.yml), and [deployment validation](../.github/workflows/validate-deployment.yml).
- [Deployment overview](../deployment/README.md), [component selector](../deployment/aws/detect-deployment-changes.py), [production configuration](../deployment/aws/production_config.py), and [configuration example](../deployment/aws/github-actions.env.example).
- [Backend activation](../deployment/aws/activate-backend.sh), [frontend activation](../deployment/aws/activate-frontend.sh), [backend deployment](../deployment/aws/deploy-backend.sh), and [frontend deployment](../deployment/aws/deploy-frontend.sh).
- [Backend service](../deployment/transport-platform-backend.service) and [offline maintenance service](../deployment/transport-platform-privacy-maintenance.service).
- [Mobile installation](../mobile/INSTALL.md), [Android store bundle builder](../mobile/scripts/playstoreBuild.sh), [mobile application config](../mobile/app.config.js), and [application metadata](../mobile/app.json).
- [API contract instructions](../AGENTS.md), [readiness checklist](production-readiness-checklist.md), and [store review information](app-store-review.md).

External publishing references are intentionally limited to [Apple build uploads](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds), [Google release preparation](https://support.google.com/googleplay/android-developer/answer/9859348), and [Google staged updates](https://support.google.com/googleplay/android-developer/answer/6346149). Recheck their current requirements before changing the publishing lane or submission policy.
