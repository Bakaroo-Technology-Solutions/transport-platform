# Security and tenant isolation audit

## Scope

Admin and backend review only. No production probes or destructive testing. Authentication/security entry points and authorization boundaries require source-level tracing and isolated automated tests.

## Initial evidence

- `SecurityConfig` requires `PLATFORM_ADMIN` under `/platform/**`; company endpoints require tenant-admin, dispatcher, billing-admin or compliance-admin roles.
- Driver, rider/guardian and organization paths are separately role-gated.
- Request correlation, rate limiting, tenant context, JWT authentication, tenant-module access, legal-consent gates and mutation rejection are registered in the filter chain.
- Actuator health is public; other actuator routes require platform-admin. Verify which health details are actually exposed in production configuration.
- UI navigation audience/module filtering is not a substitute for backend authorization.
- JWT authentication reloads the user from persistence and checks that active status, subject, tenant, security version, roles and password-change time still match the token. A supplied tenant header must match the persisted user's tenant; tenant context is cleared at request entry and exit.
- Report export status/download ownership queries require both tenant ID and requesting user ID. The background worker rechecks that the export owner remains active, belongs to the recorded tenant, has an eligible role, and the tenant remains active before generating data.
- The global pagination guard rejects negative page indices and page sizes outside 1–200.
- Existing cross-tenant tests were found for ride, driver, vehicle, incident, rider relationship, audit history, trip evidence and subscription billing access patterns. This is evidence for those cases only, not blanket coverage of every endpoint.
- Organization access audit found a confirmed role-policy mismatch: all four organization, contact, contract and service-area controllers admitted dispatchers while `OrganizationAccessService` accepted only tenant admins. Updated the service to allow the same tenant-scoped dispatcher role; added service-level role/tenant tests and controller role-contract coverage. Resource lookups use `findByIdAndTenantId` for all four entity types.
- Further service/controller comparison found vehicle and incident role mismatches. Vehicle service access now matches the controller's tenant-admin, dispatcher and compliance-admin roles; incident service access now accepts tenant admins and compliance admins. Tenant-scoped access tests pass for the added roles and cross-tenant object lookup.
- Report export status/download ownership was scoped by tenant and user. Two downstream CSV/cancel queries previously relied on the earlier ownership read; added tenant and user predicates to those statements as defense in depth.
- Push-token registration previously looked up a globally unique token without tenant scope, then reassigned the loaded row to the current account. Registration now queries by tenant and token and returns a conflict if the token is already owned by another account. Portal-scope notification recipients and delivery-result updates also include tenant/user ownership checks, with targeted tests for tenant-scoped registration, duplicate-token conflict and recipient resolution.

## Verification matrix

| Control | Evidence reviewed | Remaining validation |
|---|---|---|
| Authentication | Stateless JWT filter chain | Token expiry/refresh, signing-key rotation, issuer/audience and logout/revocation cases |
| Role authorization | Route groups in `SecurityConfig` | Per-controller method guards and role boundary tests |
| Tenant isolation | Tenant context filter is installed | Trace tenant-bound repositories, IDs in path/body, exports, attachments, caches and schedulers |
| Rate limiting | Auth rate-limit filter plus scheduled cleanup | Distributed behavior under multiple instances and resource bounds |
| CSRF/CORS/headers | Stateless CSRF disabled; CORS, CSP, frame denial and HSTS configured | Cookie/token transport assumptions, exact production origin policy and proxy behavior |
| Sensitive data | Privacy subsystem and data inventory exist | Logs, audit payloads, exports, backups, retention and deletion behavior |
| Files | Driver document endpoints/storage cleanup exist | MIME/content inspection, size/path limits, authorization and malware-scan failure behavior |
| Actuator | Health public; remaining routes role-protected | Profile-specific exposure and information disclosure |

The push-token registration path had a confirmed cross-tenant row reassignment risk; the lookup is now tenant-qualified and conflicts are handled explicitly. The review remains open for complete admin exports, file access, notification destinations, custom repositories, cache use and background tasks; these fixes and scoped tests are not a certification of the full application.

Organization, contract and service-area management routes are visible only to tenant admins and dispatchers in the company navigation; backend company endpoints remain the authorization boundary. Navigation audience tests and controller role-contract tests cover the declared boundaries. This UI filtering is not treated as proof of backend access control; authenticated HTTP integration tests for direct URL/API role boundaries remain open.

Organization primary contact selection previously loaded active contacts and rewrote their `primary` flags with no serialization. Parallel create/update/activate/deactivate/primary operations could leave more than one primary contact. Added a tenant workflow row lock before contact lookups for all primary-affecting mutations; editing the current primary to false now promotes and audits an active fallback. Tests cover lock order and fallback reassignment. The lock serializes contact mutations within a tenant; this favors integrity over parallel contact writes and should be watched if write volume grows. No schema change was required.
