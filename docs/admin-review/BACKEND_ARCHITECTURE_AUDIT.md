# Backend architecture audit

## Inventory

Spring Boot service in `backend/`, using Spring MVC, Spring Security, JPA, Flyway and MySQL. Feature packages include auth, tenant/platform, user/role, organization, rider/guardian, driver/vehicle, ride/route/dispatch/location, incidents/compliance, billing/driver earnings, reports, notifications, privacy, legal and audit. Scheduled processes include auth-rate cleanup, operational metrics, privacy retention, push delivery/receipts, recovery email, document cleanup, subscription lifecycle and report export. No WebSocket mapping was found in the initial controller scan; location and dispatch APIs must be reviewed for actual polling/event behavior.

## Security and tenancy baseline

`SecurityConfig` is stateless, routes platform and company endpoints by role, and installs correlation, rate-limit, tenant-context, JWT, module-access, legal-consent and rejected-mutation filters. This is a strong defense-in-depth outline, not proof of tenant isolation. Continue tracing tenant IDs from authenticated context through every controller, service and repository query; review cross-tenant object lookup, exports, file access, scheduler execution and platform-admin exceptions.

## Reliability and data integrity

The architecture uses service-layer business validation, JPA transactions, Flyway and explicit idempotency services in selected workflows. Review each safety-sensitive lifecycle mutation and concurrent path for transaction boundary, lock scope, retry semantics, unique constraints, replay behavior and audit outcome. Scheduled jobs use in-process scheduling; multi-instance duplication/locking remains an operational question until each job's claim/lease semantics are verified.

Ride lifecycle methods use centralized `RideStatusWorkflow` checks and take a tenant dispatch lock. Review found duplicate consecutive tenant lock calls in `updateCompanyRide` and `splitCompanyRoundTrip`; the first update call also used bare `orElseThrow()`, preventing its intended not-found mapping from running. Removed the duplicate calls and made missing-tenant handling consistently return the API's 404 resource-not-found response. No business state rules or API contracts changed.

Organization, contact, contract and service-area endpoints already expose tenant-scoped CRUD/search/status operations and explicit request/response DTOs. Added admin UI adapters only; no backend API, schema, dependency or generated contract changes were needed. Their relationship and concurrent mutation semantics still need a focused service/repository review. The prior broad `mvn verify` run preceded only frontend additions; RideService cleanup was covered by the 3-test targeted suite and earlier full verify noted above.

## Baseline verification

`mvn -B -q verify` completed. Surefire reports contain 526 tests, zero failures, zero errors and zero skips across 147 reports. The test configuration exercised MySQL-backed integration suites. No load test, production deployment, penetration test or privacy-regulatory assessment has been performed.

## Findings and scores

Provisional security/tenant isolation 7/10, low confidence, based on filter-chain structure only. Reliability 6/10 provisional; transaction and job-level checks are pending. Performance, capacity, database-plan quality and observability are unscored until measured and inspected. No production readiness or regulatory compliance claim is made.

| Priority | Finding / question | Status |
|---|---|---|
| Critical | Verify tenant scoping and authorization at each administrative resource lookup, mutation, report and export. | Open |
| High | Check scheduled job duplication and safe claim semantics in multi-instance deployment. | Open |
| High | Verify state transitions, idempotency and transaction rollback for dispatch, billing and legal publication. | Open |
| High | Inspect Actuator exposure, structured logs, sensitive-data redaction and request correlation. | Open |
| Medium | Establish query and capacity evidence before adding caches or changing infrastructure. | Open |
