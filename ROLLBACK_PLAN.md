# Backend Spring Boot migration rollback plan

## Rollback triggers

Roll back the backend artifact if production-like validation identifies an API response/status regression, authentication or authorization change, tenant boundary failure, consent/privacy/audit issue, canonical JSON/hash mismatch, database compatibility failure, or unresolved actionable dependency advisory.

## Application rollback

1. Stop promotion of the Boot 4.2.0 artifact; do not deploy it as part of this migration.
2. Rebuild the previous backend revision at `c8d684dd1a137dd50db3c51be5e2424e59ce7a1b` (Spring Boot 3.5.16 / Java 25), using its original Maven dependency management and application configuration.
3. Roll back the backend service/artifact using the existing deployment procedure. No deployment configuration or architecture change is part of this work.
4. Verify health/readiness endpoints, authentication and authorization, tenant-scoped requests, legal consent workflows, JSON responses, audit/privacy behavior, metrics, and the normal application logs before reopening traffic.

## Source rollback

No commit was made. To discard the migration, restore only the modified backend POM, source, resource, and test files to the recorded starting revision and remove the four migration documents. Review the restore set before applying it so that unrelated working-tree changes are not removed. The baseline worktree was clean when this migration began.

## Database and data

No production database was accessed or changed. No migration file or schema version was added, removed, or edited. The test suite exercised disposable MySQL test environments only. Therefore, a code rollback requires **no database rollback, data restore, or compensating migration**. If future changes introduce a schema migration, this plan must be revised with a verified forward/backward database procedure before deployment.

## Jackson 3 conversion

The Boot 4 release uses Jackson 3 for application APIs and HTTP conversion. If a serialization or canonical-hash regression is found, roll back to the previous Boot 3.5 application revision rather than mixing Jackson 2 and Jackson 3 mapper/tree types. Verify serialized output and hashes against captured fixtures before promotion.
