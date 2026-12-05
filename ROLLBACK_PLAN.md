# Backend Spring Boot migration rollback plan

## Rollback triggers

Roll back the backend artifact if production-like validation identifies an API response/status regression, authentication or authorization change, tenant boundary failure, consent/privacy/audit issue, canonical JSON/hash mismatch, database compatibility failure, or unresolved actionable dependency advisory.

## Application rollback

1. Stop promotion of the Boot 4.2.0 artifact; do not deploy it as part of this migration.
2. Rebuild the previous backend revision at `c8d684dd1a137dd50db3c51be5e2424e59ce7a1b` (Spring Boot 3.5.16 / Java 25), using its original Maven dependency management and application configuration. This revision already includes legal consent, V32/V33, and account-deletion behavior; do not roll back to a pre-consent application that could bypass required acceptance.
3. Roll back the backend service/artifact using the existing deployment procedure. No deployment configuration or architecture change is part of this work.
4. Verify health/readiness endpoints, authentication and authorization, tenant-scoped requests, legal consent workflows, JSON responses, audit/privacy behavior, metrics, and the normal application logs before reopening traffic.

## Database and data

V32 and V33 are already present at the recorded migration baseline. The Boot upgrade introduced no additional migration or schema version. Keep the database at V33 during an application rollback; do not remove the tables or edit Flyway history to simulate a downgrade. Use the prior application artifact only after confirming it supports the current schema and preserves the consent gate.

Account deletion irreversibly removes credentials and related records and anonymizes the account. Reverting application code cannot restore a deleted account or its original identity. Do not restore deleted account data from a backup as part of a routine code rollback; any exceptional recovery requires a separate legal/privacy decision and a verified recovery procedure.

No production database was accessed or changed during the framework migration. A code rollback therefore does not call for a schema downgrade, but V32/V33 remain installed and account deletion remains irreversible.

## Source rollback

The migration is committed on `migrate-to-springboot4`. Roll back the application to the recorded pre-Boot revision or a compatible artifact; do not reset shared branch history or revert V32/V33, consent enforcement, account deletion, or unrelated product changes. Review any source rollback set before applying it so unrelated changes are preserved.

## Jackson 3 conversion

The Boot 4 release uses Jackson 3 for application APIs and HTTP conversion, with an isolated Jackson 2 encoder only to preserve existing idempotency fingerprints. If a serialization or hash regression is found, roll back to the previous compatible application revision without changing the database; verify public JSON and persisted hash fixtures before promotion.
