# Backend architecture audit

## Inventory

Spring Boot service in `backend/`, using Spring MVC, Spring Security, JPA, Flyway and MySQL. Feature packages include auth, tenant/platform, user/role, organization, rider/guardian, driver/vehicle, ride/route/dispatch/location, incidents/compliance, billing/driver earnings, reports, notifications, privacy, legal and audit. Scheduled processes include auth-rate cleanup, operational metrics, privacy retention, push delivery/receipts, recovery email, document cleanup, subscription lifecycle and report export. No WebSocket mapping was found in the initial controller scan; location and dispatch APIs must be reviewed for actual polling/event behavior.

## Security and tenancy baseline

`SecurityConfig` is stateless, routes platform and company endpoints by role, and installs correlation, rate-limit, tenant-context, JWT, module-access, legal-consent and rejected-mutation filters. This is a strong defense-in-depth outline, not proof of tenant isolation. Continue tracing tenant IDs from authenticated context through every controller, service and repository query; review cross-tenant object lookup, exports, file access, scheduler execution and platform-admin exceptions.

## Reliability and data integrity

The architecture uses service-layer business validation, JPA transactions, Flyway and explicit idempotency services in selected workflows. Review each safety-sensitive lifecycle mutation and concurrent path for transaction boundary, lock scope, retry semantics, unique constraints, replay behavior and audit outcome. Scheduled jobs use in-process scheduling; multi-instance duplication/locking remains an operational question until each job's claim/lease semantics are verified.

Ride lifecycle methods use centralized `RideStatusWorkflow` checks and take a tenant dispatch lock. Review found duplicate consecutive tenant lock calls in `updateCompanyRide` and `splitCompanyRoundTrip`; the first update call also used bare `orElseThrow()`, preventing its intended not-found mapping from running. Removed the duplicate calls and made missing-tenant handling consistently return the API's 404 resource-not-found response. No business state rules or API contracts changed.

Organization, contact, contract and service-area endpoints already expose tenant-scoped CRUD/search/status operations and explicit request/response DTOs. Added admin UI adapters only; no API, schema, dependency or generated contract changes were needed. The backend service role mismatch and contact primary mutation race have now been corrected and tested.

Follow-up tracing found the organization service authorization did not match its controllers: dispatchers passed controller checks but were rejected by `OrganizationAccessService`. It now recognizes tenant admins and dispatchers, and rejects other operational roles at that service boundary. Four entity lookups remain tenant-qualified. Organization contact primary changes acquire a workflow lock before reading contact rows. When editing the current primary to `false`, the service now promotes an active fallback and records a separate audit event. Tests cover role parity, tenant-qualified lookups, lock ordering, and fallback/audit behavior.

Broader role tracing found the same mismatch in `VehicleAccessService` (controllers allowed tenant admins, dispatchers and compliance admins, while the service allowed only tenant admins) and `IncidentAccessService` (controllers allowed compliance admins, while the service allowed only tenant admins). Service policies now match declared controller roles while still requiring a nonblank authenticated tenant; role and cross-tenant lookup tests cover vehicle and incident boundaries. Driver, rider/guardian, route, billing, compliance and report access helpers were checked against their controller roles in this pass; no additional mismatch was confirmed in those helpers.

Report export status checks already scope by tenant, user and expiry; request payload reads also scope by tenant/user. Cancel and final CSV retrieval had only resource-ID predicates after the scoped check, so those SQL statements now include tenant/user predicates as well. Scheduler review verified export owner/role/tenant checks before work and per partition/page, push claim leases with `FOR UPDATE SKIP LOCKED`, and owner/tenant matching between notifications and device tokens. Broader multi-instance load/failure testing remains open.

Notification ownership tracing found that portal-token registration used a globally unique push-token lookup, which could load a row owned by another tenant before changing its owner fields. Registration now queries by authenticated tenant and token; if the global unique token belongs to another account, it returns a conflict rather than reassigning the row or leaking a database constraint error. Portal recipient resolution also verifies app-user tenant for each portal-scope row, and push delivery-result updates require token ID, tenant ID and app-user ID together. Tests cover scoped registration, duplicate-token conflict and recipient ownership; provider and multi-instance behavior remain unmeasured.

## Baseline verification

`mvn -B -q verify` completed after the access-service and notification tenant-scope changes. Surefire reports contained 543 tests, zero failures, zero errors and zero skips across 153 reports. The final push-token conflict and concurrent duplicate-insert handling changes were verified by focused notification tests afterward. The full suite includes MySQL-backed integration runs. No load test, production deployment, penetration test or privacy-regulatory assessment has been performed.

## Findings and scores

Provisional security/tenant isolation 7/10, low confidence, based on filter-chain structure only. Reliability 6/10 provisional; transaction and job-level checks are pending. Performance, capacity, database-plan quality and observability are unscored until measured and inspected. No production readiness or regulatory compliance claim is made.

| Priority | Finding / question | Status |
|---|---|---|
| Critical | Verify tenant scoping and authorization at each administrative resource lookup, mutation, report and export. | Open |
| High | Check scheduled job duplication and safe claim semantics in multi-instance deployment. | Open |
| High | Verify state transitions, idempotency and transaction rollback for dispatch, billing and legal publication. | Open |
| High | Inspect Actuator exposure, structured logs, sensitive-data redaction and request correlation. | Open |
| Medium | Establish query and capacity evidence before adding caches or changing infrastructure. | Open |
