# Backend migration plan: Spring Boot 4.2.0

## Scope and baseline

- **Scope:** `backend/` Maven application and only those directly required backend configuration or integration changes. The baseline already contains the legal-document/consent flows, account-deletion feature, and related web/mobile code, plus V32/V33 schema migrations. Those are part of the cumulative PR scope, but not new product work in the Boot migration delta.
- **Starting point:** `rfp-phase-01-tenant-configuration`, commit `c8d684dd1a137dd50db3c51be5e2424e59ce7a1b`; worktree was clean before the migration.
- **Requested target:** Spring Boot 4.2.0; its Maven Central BOM manages Spring Framework 7.1.0, Spring Security 7.2.0, Java 25, and the compatible ecosystem.
- **Baseline:** Java 25.0.3 and Maven 3.9.10. `mvn -f backend/pom.xml clean compile test-compile` and `mvn -f backend/pom.xml clean test` completed before changes. Surefire reports show **518 tests, 518 passed, 0 failed, 0 errors, 0 skipped**. Routine error-level log entries occurred during expected error-path tests; they were not test failures.
- **Repository guidance:** Root `AGENTS.md` requires generated API-contract sync and both generated client files when backend API records/enums/dependencies/schema generation change. The migration should not require contract changes; run the generator/check regardless and inspect any changes rather than hand-editing generated clients. Keep CI contract drift enforcement.

## Compatibility findings

| Area | Starting state | Target / action |
|---|---|---|
| Spring Boot | 3.5.16 parent | Upgrade to stable 4.2.0 (verified at Maven Central). |
| Spring Framework | 6.2.19 (the reported vulnerable `spring-web` and `spring-webmvc` line) | Use Boot 4.2.0 BOM's 7.1.0 line; do not retain a Spring Framework override. |
| Spring Security | Boot 3.5-managed | Let Boot 4.2.0 manage its compatible 7.2.0 line; review existing filter-chain/authz code and run security regressions. |
| Runtime/compiler | Java 25, compiler inherits parent defaults | Retain Java 25; verify effective release/compiler configuration and compile. |
| Jackson | Production code used Jackson 2 APIs across privacy/audit minimization, authentication errors, and canonical/idempotency serialization. | Migrated application JSON, MVC conversion, privacy, and JWT serialization to Boot-managed Jackson 3.1.8. Retain a narrowly scoped Jackson 2 encoder only for previously persisted idempotency hashes; it preserves old property ordering, ISO date settings, and invoice timestamp behavior, with fixed pre-upgrade hash fixtures. |
| Embedded servlet engine | Explicit Tomcat 10.1.61 pin | Remove the 10.1 pin and use Boot 4.2.0's Tomcat 11.0.27 (Jakarta Servlet 6.1-compatible) line. |
| Springdoc | 2.8.8, Spring Boot 3 generation | Upgrade to stable Springdoc 3.2.1, the Boot 4-compatible generation. |
| Flyway | Direct `flyway-core` and `flyway-mysql` | Replace the core integration with Boot's modular `spring-boot-starter-flyway`; retain the MySQL database module and let Boot manage Flyway 12.11.0. |
| Boot starters | Legacy `spring-boot-starter-web` | Use `spring-boot-starter-webmvc` for the servlet MVC application. Keep other directly used Boot starters unless Boot 4 migration/build findings require the matching module starter. |
| External direct integrations | JJWT 0.12.6 and Microsoft Graph SDK 6.72.0 | Advance to Maven Central stable releases JJWT 0.13.0 and Graph 6.75.0; retain Azure Identity 1.19.0, already current stable. Compile and exercise token and integration adapter tests. |
| Version overrides | Several direct properties predate the Boot 4 BOM | Remove older, redundant overrides (Netty, Logback, Micrometer, Commons Lang, Byte Buddy) in favor of newer compatible BOM versions. Preserve explicit non-BOM integrations (JJWT, Microsoft Graph, Azure Identity, Guava) unless the resolved graph or tests demonstrate incompatibility. Log4j2, OpenTelemetry, and Jackson 2 are equal to Boot 4.2 BOM values; no reason to force older or divergent values. |
| Vulnerability scan | Previous scan reported `spring-web` and `spring-webmvc` 6.2.19 | Confirm resolved production graph contains Spring Framework 7.1.x and that the repository CI vulnerability scanner no longer reports the advisories; scan the post-migration production dependency tree. |
| Config, persistence, security, and API | Existing YAML, migrations, MySQL schema, DTOs, filters, and generated clients | Preserve semantics; change only properties or APIs proven incompatible by Boot 4 migration/build/runtime evidence. No database migration or API contract change is planned. |

## Migration phases

1. **Baseline** — completed before edits: clean compile, test compilation, and full test suite on Java 25; 518/518 tests passed.
2. **Framework and compatible integration bridge** — initially upgrade Boot and retain Jackson 2 while assessing compatibility. This was an interim decision, not the final Jackson state.
3. **Native Jackson 3 conversion** — remove `spring-boot-jackson2`; migrate application and test mapper/tree types, Jackson exception handling, and HTTP converter usage; retain JSON contract and audit/idempotency behavior through regression tests.
4. **Resolve Boot 4 source/config/test incompatibilities** — review compiler errors, Boot migration warnings, configuration metadata, test API and runtime behavior; make the smallest compatible source/config changes. Do not relax security, consent, tenancy, privacy/audit, serialization, or test assertions. Compile and run tests after the phase.
5. **Full regression and supply-chain validation** — clean verification with Java 25, execute API-contract synchronization/drift checks, scan the resolved production dependency graph with the repository's CI scanner, verify Spring 7.1 replaces Spring 6.2.19, and inspect final diffs.

## File-level changes anticipated and applied

| File(s) | Change | Behavior constraint |
|---|---|---|
| `backend/pom.xml` | Boot 4.2.0 parent, MVC/Flyway starters, Jackson 3 for application serialization, isolated Jackson 2 compatibility dependencies for persisted idempotency hashes, Springdoc 3.2.1, Retry 2.0.13, Testcontainers 2 module IDs and focused test starters; remove obsolete framework pins | Keep application starters and integrations, security, database connector, and test coverage; use Boot BOM for compatible transitive versions. |
| `backend/src/main/java/com/transportplatform/tms/TmsApplication.java` | Update the relocated Boot security auto-configuration exclusion | Continue excluding only the generated default user-details service; do not broaden security exclusions. |
| `backend/src/main/java/com/transportplatform/tms/common/config/DevelopmentSeedConfiguration.java` | Update the relocated Flyway customizer import | Retain the explicit opt-in and local/dev-only guard unchanged. |
| `backend/src/main/java/com/transportplatform/tms/features/notification/application/NotificationDeliveryHealthIndicator.java` | Update relocated health API imports | Preserve the indicator name and returned terminal email failure count. |
| `backend/src/main/resources/application.yml` | Remove Jackson2-specific HTTP converter selection and configuration; Jackson 3 emits Java time values as ISO strings by default | Keep current HTTP date representation; no public serialization changes. Database migrations and consent/account-deletion behavior remain unchanged from baseline. |
| `backend/src/test/java/**` | Update Boot 4 test package names, `@MockBean` to Spring's `@MockitoBean`, new REST test API package, explicit test starters, and ambiguous `MediaType` import | Preserve test assertions, test scope, test isolation, and all 518 tests. |
| `backend/src/test/resources/META-INF/spring.factories` and `PrivacyTestEnvironment.java` | Use Boot 4's relocated `EnvironmentPostProcessor` interface and registration key | Preserve the higher-priority disposable privacy fixture keys; do not use host/deployment secrets in tests. |
| Generated web/mobile contracts, deployment, SQL migrations | No generated contract, deployment, or SQL source change required by the framework upgrade | Run contract sync/guard; preserve deployment Java 25 and CI drift validation. V32/V33 are pre-existing in the baseline and are not to be reverted as part of an application rollback. |

## Risks and mitigations

- **Jackson behavior and canonical values:** Jackson 3 is a major API/behavior transition, and production paths rely on serialized request bytes/hashes. Keep regression checks for public JSON, Java time, null/enum behavior, privacy-redacted audit payloads, and canonical hash inputs. Do not silently change wire JSON or canonical persisted values.
- **Security and tenant isolation:** Spring Security 7 changes can compile while altering request matcher semantics. Review authorization matchers and retain authentication, authorization, CSRF/CORS, rate limits, tenant scoping, and security tests; do not use permissive fallback rules.
- **Boot 4 module split:** Starter reorganizations may change auto-configuration activation. Inspect the resolved tree and application-context tests, especially servlet MVC, Flyway/MySQL, JPA, validation, actuator, security, and test slices.
- **Flyway/database compatibility:** Flyway upgrade must not rewrite or modify existing schemas/data. Run migration-related tests only against their configured test database and review generated SQL/change set diffs.
- **Advisories and explicit pins:** The current Jackson BOM override and Tomcat 10.1 pin must be evaluated against Boot 4 management rather than blindly retained. Keep a security override only if evidence shows the managed version is vulnerable and the override is compatible.
- **Unverified runtime environments:** CI and deployment use Java 25, but local tests may lack external services. Report exact test/scanner outcomes and don't claim production integration validation where none was run.

## Acceptance criteria

- Parent and dependency graph use Spring Boot 4.2.0 and Spring Framework 7.1.x; neither `spring-web` nor `spring-webmvc` remains at 6.2.19.
- `mvn -B -q clean verify` passes with Java 25, or remaining failures are precisely identified with an actionable blocker and no falsely reported success.
- Baseline test count/pass rate is maintained or improved: 518/518 with no disabled, deleted, or skipped tests.
- Production dependency security scan reports no unresolved actionable findings, including the two reported Spring Framework artifacts.
- API contracts stay unchanged unless an evidenced migration necessity requires an approved compatible change; if affected, regenerate both clients with the repository generator and pass CI drift validation.
- Preserve database schema/data, auth/authorization, tenant boundaries, legal consent, JSON and canonical serialization, privacy/audit semantics, logging/metrics, and deployment architecture.
- No commit, push, merge, or deployment is part of this requested migration.
