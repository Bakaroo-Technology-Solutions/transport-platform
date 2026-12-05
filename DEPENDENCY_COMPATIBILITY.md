# Backend dependency compatibility

## Resolved target versions

The backend uses Maven parent `org.springframework.boot:spring-boot-starter-parent:4.2.0`, Java 25, and Maven 3.9.10. The versions below were read from the resolved production dependency graph after the migration.

| Component | Starting state / resolution | Target resolution | Compatibility decision |
|---|---|---|---|
| Spring Boot parent | 3.5.16 | 4.2.0 | User-requested stable release, verified on Maven Central. |
| Spring Framework | 6.2.19 | 7.1.0 (`spring-core`, `context`, `web`, `webmvc`, etc.) | Use Boot BOM management; removes both previously flagged 6.2.19 artifacts from the graph. |
| Spring Security | Boot 3.5-managed | 7.2.0 | Boot 4.2.0-managed line; preserve existing authorization and authentication implementation. |
| Java | 25 | 25 | Existing Java target already meets request; local runtime is 25.0.3. |
| Embedded Tomcat | Explicit 10.1.61 | 11.0.27 | Remove incompatible Servlet 6.0-era pin; use Boot 4's Tomcat 11/Jakarta Servlet line. |
| Springdoc MVC UI | 2.8.8 | 3.2.1 | Migrate to the stable Boot 4-compatible generation. |
| Flyway | Core + MySQL modules, Boot 3 management | 12.11.0 | Replace direct core integration with `spring-boot-starter-flyway`; keep `flyway-mysql` for the existing MySQL database. |
| Hibernate ORM | Boot 3 managed | 7.4.15.Final | Boot 4 BOM managed with Spring Data JPA starter. |
| Jackson 3 | Boot-managed, previously not used directly | 3.1.8 (Boot-managed) | Native application mapper/tree APIs and Spring MVC JSON conversion. Java time support is built in; ISO-8601 output matches the existing HTTP contract. |
| Jackson 2 compatibility | Existing BOM override `2.21.8` | Boot-managed 2.21.8, used only by the legacy idempotency fingerprint encoder (and Azure SDK internals) | Removed `spring-boot-jackson2` and the direct `jjwt-jackson` dependency. A dedicated Jackson 2 mapper is intentionally retained to reproduce persisted pre-upgrade idempotency hashes, including invoice date-timestamp encoding. Application/MVC/JWT serialization uses Jackson 3. |
| Spring Retry | Previously Boot 3 managed | 2.0.13 | Boot 4 BOM no longer manages this library; pin current stable compatible release explicitly. |
| JJWT | Explicit 0.12.6 | 0.13.0 | Latest stable on Maven Central; compile and auth/token regression tests confirm existing use. |
| Microsoft Graph SDK | Explicit 6.72.0 | 6.75.0 | Latest stable on Maven Central; keep existing Graph integration/auth flow. |
| Azure Identity | Explicit 1.19.0 | 1.19.0 | Already current stable on Maven Central; no change needed. |
| Testcontainers | Boot 3 managed 1.x artifacts | 2.0.5 | Rename modules to `testcontainers-junit-jupiter` and `testcontainers-mysql`; test-only scope. |
| MySQL connector | BOM managed | 26.10.0 | Boot 4 BOM managed; runtime scope retained. |
| Netty | Explicit 4.1.140.Final | 4.2.20.Final | Remove older family override and use the newer Boot 4 BOM line. |
| Logback | Explicit 1.5.38 | 1.6.6 | Remove older override and use Boot BOM management. |
| Micrometer | Explicit 1.15.12 | 1.18.0 | Remove older override and use Boot BOM management. |
| Guava | Explicit dependency management 33.8.0-jre | 33.8.0-jre | Not replaced; no Boot BOM conflict was introduced. |
| Maven compiler/Surefire | Inherited from parent | 3.16.0 / 3.6.1 | Boot 4 parent manages JDK 25-compatible versions; existing Byte Buddy agent configuration resolves using the inherited 1.18.17 property. |

## Explicit override review

- Removed the local `jackson-bom.version=2.21.8` override. Boot 4.2.0 manages Jackson 2 independently at 2.21.8 and Jackson 3 through the distinct `jackson-bom.version=3.1.8` property. The old property name would otherwise override the Jackson 3 BOM incorrectly.
- Migrated application/test imports from Jackson 2 databind/core APIs to Jackson 3 `tools.jackson` APIs, updated JSON tree traversal for the Jackson 3 tree model, and removed the Jackson 2 Boot bridge.
- The dedicated legacy idempotency encoder uses Jackson 2 databind and JSR-310 to keep hashes already stored in billing and booking tables stable. Do not remove it or alter its mapper settings without a data migration/dual-hash compatibility strategy and tests against the pre-upgrade fixtures.
- Jackson 2 may also appear through Azure SDK internals (including Microsoft Graph Core's JJWT Jackson integration); do not exclude these transitive libraries without verifying affected SDK runtime paths.
- Removed `tomcat.version=10.1.61`: this conflicts with Boot 4's required Tomcat 11 line. Boot now resolves 11.0.27.
- Removed the older explicit Netty, Logback, Micrometer, Commons Lang, and Byte Buddy properties; Boot's managed versions are newer and compatible. The retained Surefire agent argument uses the parent-managed Byte Buddy version.
- Removed duplicate explicit versions for dependencies whose version is managed by Boot. Kept external integrations and Guava overrides where the Boot BOM does not supply a more appropriate managed version.
- Changed Flyway to the Boot starter while retaining its MySQL module; did not alter migration scripts or database behavior.

## Product and schema baseline

The migration baseline already contains legal-document publishing and consent enforcement, V32/V33, mobile account deletion, and the related web/mobile flows. These features are included in the cumulative PR scope but are not changes introduced by the Spring Boot dependency upgrade. The migration added no database version and this compatibility report does not replace product-flow or App Store review.

## Vulnerability result

The repository production-graph scanner examined **181 packages** and reported **0 affected packages**. Neither Spring Web artifact is resolved at 6.2.19; both are 7.1.0. The explicit Jackson 2 compatibility dependencies remain at 2.21.8, were already present transitively, and a targeted advisory scan found no known CVEs.
