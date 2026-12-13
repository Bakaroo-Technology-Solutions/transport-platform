# Admin frontend and backend review — in progress

This review follows the supplied comprehensive brief and excludes mobile source changes. The branch combines a Spring Boot 4 migration with mobile UX work; the latter changes only mobile files, while the requested admin/backend audit is a separate scope.

## Verified baseline

- Frontend baseline: 52 files, 171 tests. Current-tree suite: 57 files, 184 tests passed.
- Frontend TypeScript: passed.
- Frontend production build: public and admin builds passed; build isolation/indexing checks passed.
- Backend Maven verification: completed; 526 reported tests, zero failures/errors/skips across 147 reports.

## Implemented change

The dispatch board blocks duplicate remove-driver/remove-vehicle requests per ride/resource and shows pending feedback until the operation settles. Dispatch filter, page, sort and date state now round-trips through the URL. Rider detail requests are canceled on route changes; driver, vehicle, route and ride detail requests ignore stale results and validate IDs. Ride location polling ignores responses after cleanup, and report export polling is sequential. The authenticated shell isolates page render errors, refreshes notifications once per signed-in user/tenant plus every minute, and retains last known notification data after refresh failure. Active navigation announces the current page to assistive technology. Duplicate tenant dispatch locks were removed from ride update/split transactions and missing-tenant handling was made consistent. Added company admin organization/contact/contract/service-area management with role-aware Partners navigation, API-backed list/filter/edit/create and status workflows; form constraints now align with backend lifecycle/date/coverage rules.

Frontend typecheck, all 185 frontend tests, public/admin production builds and site isolation checks passed. New UI tests cover report request ordering and ensure persisted export status does not carry across signed-in user changes. Backend full `mvn verify` passed: 153 reports, 543 tests, zero failures/errors/skips; focused notification tests passed after the final duplicate-token failure-path change. The broader controller/repository audit found and fixed vehicle and incident service-role mismatches and tenant-scoped push-token/notification lookups.

Pagination review found an existing global MVC interceptor that rejects negative page numbers and sizes outside 1–200. The initial direct-`PageRequest` search was a false positive for an unbounded request-size vulnerability; no pagination change was made.

## Current assessment

Initial route and feature inventory is recorded in `ADMIN_FRONTEND_AUDIT.md`. Initial security architecture observations are in `SECURITY_TENANT_ISOLATION_AUDIT.md`. These are provisional. No comprehensive tenant-isolation certification, performance/capacity claim, WCAG compliance claim, or production readiness claim is made yet.

## Remaining work

Continue controller/service/repository tracing for tenancy and authorization; review remaining admin screens, dashboard metrics, tables, forms, exports and background jobs; add tests for new workflow mutations/errors and route-level deferred responses; perform browser viewport and assistive-technology review; measure performance before scoring. Browser automation was unavailable during this pass. The comprehensive brief remains in progress: no blanket tenant-isolation, accessibility, capacity or production-readiness claim is supported yet. No deployment, push or mobile-source change is included.
