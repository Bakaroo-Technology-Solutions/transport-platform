# Backend migration report: Spring Boot 4.2.0

## Result

The backend migration to **Spring Boot 4.2.0** completed. The resolved graph uses **Spring Framework 7.1.0**, **Spring Security 7.2.0**, and **Java 25**. No public API contract, schema, deployment, web, or mobile product changes were needed.

## Starting point and validation

- Baseline: branch `rfp-phase-01-tenant-configuration`, HEAD `c8d684dd1a137dd50db3c51be5e2424e59ce7a1b`; clean worktree before migration.
- Toolchain: Java 25.0.3 and Maven 3.9.10 (no Maven wrapper in the repository).
- Baseline commands: `mvn -f backend/pom.xml clean compile test-compile` and `mvn -f backend/pom.xml clean test`.
- Baseline tests: **518 run, 518 passed, 0 failures, 0 errors, 0 skipped**.

## Changes delivered

- Upgraded the Maven parent to Boot 4.2.0; removed aging/conflicting Tomcat 10.1 and legacy BOM pins so Boot manages compatible framework, container, Jackson 3, logging, metrics, and Netty versions.
- Migrated to the Boot 4 servlet MVC and Flyway starters; retained the MySQL Flyway database module. Updated Springdoc to 3.2.1, the stable Boot 4-compatible release line.
- Updated the directly pinned JJWT and Microsoft Graph SDK integrations to the latest Maven Central stable releases (0.13.0 and 6.75.0 respectively); Azure Identity 1.19.0 was already current stable.
- Completed the follow-on migration from the Jackson 2 compatibility bridge to native Jackson 3 APIs. Removed `spring-boot-jackson2`, migrated application and test mapper/tree APIs to `tools.jackson`, and selected Spring Framework's Jackson 3 HTTP converter in the focused MVC test. Jackson 3's built-in Java time support and ISO date output preserve the existing public date shape.
- Updated Boot 4 package moves in the application and tests; migrated test-only Testcontainers artifacts to the 2.0 module names and restored the relevant isolated test starters and TestRestTemplate auto-configuration.
- Updated the test-only environment postprocessor registration to Boot 4's relocated interface while retaining the isolated fixture-key behavior.
- No production database migrations, schema edits, authorization changes, consent changes, generated contract changes, or deployment/runtime architecture changes.

## Final build and tests

**Command:** `mvn -B -f backend/pom.xml clean verify`  
**Result:** succeeded (exit code 0).  
**Tests:** **518 run, 518 passed, 0 failures, 0 errors, 0 skipped**. This meets the 518-test baseline.

The focused Jackson 3 regression selection also passed **27/27 tests**, covering JWT serialization/parsing, legal document JSON, privacy processing, and ISO-date HTTP responses.

The required API contract sync (`node scripts/sync-api-contracts.mjs --clean`) completed, and the repository contract guard passed (`node --test scripts/check-api-contracts.test.mjs`: 7/7). The web and mobile generators both ran; no API shape change was required.

## Dependency security scan

The production Maven dependency graph was regenerated and scanned with the repository's CI scanner:

- Resolved graph: **181 production packages**.
- OSV scanner: **0 affected packages**, no unresolved advisories.
- The previously flagged `spring-web` and `spring-webmvc` 6.2.19 versions are absent; both now resolve to **7.1.0**.
- `spring-security-core` and `spring-security-web`: **7.2.0**.

The first local scanner invocation encountered a Python CA trust-store error. The scanner was rerun successfully using a locally installed public CA bundle; no TLS verification was disabled and no project scanner code was modified.

## Jackson 3 compatibility notes

The backend now uses Jackson 3 for application-owned serialization, JSON tree processing, Spring MVC conversion, and JJWT claim serialization through JJWT's serializer/deserializer SPI. The privacy minimizer was adapted to Jackson 3's `StringNode`, `properties()`, and `propertyNames()` APIs. Jackson annotations remain under `com.fasterxml.jackson.annotation`, as required by Jackson 3. Java time support is built into Jackson 3; no JavaTimeModule registration is needed.

Serialization-sensitive behavior remains covered by the privacy/audit, legal document, idempotency, JWT round-trip, and HTTP response tests. Jackson 3's default Java time output is ISO-8601, matching the prior configured HTTP output. The direct Jackson 2 bridge and JJWT Jackson 2 dependency are removed. Jackson 2 artifacts still appear transitively inside Azure SDK dependencies; they remain confined to those third-party internals and are not used by application-owned serialization.

## Delivery state

No commit, push, merge, or deployment was performed. The working tree contains the migration changes and the requested migration documentation.
