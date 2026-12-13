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

No confirmed tenant isolation vulnerability has been found in the reviewed paths. Review remains open for all admin exports, file access, notification destinations, custom repositories, cache use and background tasks; the evidence above is not a certification of the full application.

Organization, contract and service-area management routes are visible only to tenant admins and dispatchers in the company navigation; backend company endpoints remain the authorization boundary. This UI filtering is not treated as proof of backend access control. Direct-route and API role-boundary tests for these newly linked pages still need to be added.
