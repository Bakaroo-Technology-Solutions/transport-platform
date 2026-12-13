# Admin frontend audit

## Scope and current status

Review scope is platform administration and company administration in `frontend/`. The mobile UX commits themselves did not change this tree. PR #87 also includes a distinct Spring Boot 4 migration. This audit evaluates the current branch, not only those mobile commits.

Baseline: `npm test -- --run` passed 52 files / 171 tests. Current-tree checks passed `npm run typecheck`, 57 test files / 185 tests, and full `npm run build`, including public/admin bundle isolation checks. These are automated checks, not browser accessibility or performance measurements. Live browser inspection was attempted but the browser automation host was unavailable.

## Route and feature inventory

| Area | Routes / screens |
|---|---|
| Authentication | `/login`, `/forgot-password`, `/reset-password`, `/verify-email`, `/verify-application-email`; protected password, authenticator and legal-consent pages |
| Platform administration | `/platform`, profile, tenants, tenant transport compliance, company applications, users, subscription plans/billing, privacy retention, legal documents, tenant subscriptions, feature flags, roles, audit logs |
| Company operations | dashboard, security, users, notifications/templates, compliance/transport compliance, incidents, reports, settings, subscription billing/privacy retention, organizations/contacts, contracts, service areas, riders/details, rides/details, dispatch, routes/details, recurring rides/details, guardians/details, drivers/details, vehicles/details, pricing rules/details, invoices/details, payments/details, driver earnings, receivables, roles, audit logs |
| Other portals | Driver, rider/guardian and organization workspaces are present in the shared frontend but outside this admin-specific screen score. |

Navigation is assembled by `app/layouts/appShellNavigation.tsx`; route composition and role wrappers are in `app/router/AppRouter.tsx`. The navigation definition filters by audience and runtime module access. Continue validating parity between that filtering and direct-route authorization.

## Baseline observations

- The app separates public, platform, company and portal route trees; pages are lazy-loaded.
- Company navigation contains many operational destinations. The code groups them into sections, but compact-mode behavior, keyboard traversal, narrow layouts, and preservation of list state need live browser verification.
- Runtime module access controls navigation visibility. Hidden navigation alone is not an authorization boundary; protected route and server checks must remain authoritative.
- Automated frontend baseline is green. Visual density, table behavior, empty/error states and WCAG 2.2 AA remain unverified by assistive technology and viewport testing.

## Bundle observation

The production admin build emits a PDF worker (~1.28 MB) and PDF chunk (~558 KB uncompressed) as separate assets, while route pages use lazy imports. This suggests the PDF viewer need not be in the initial route bundle, but transfer/parse impact and actual route load must be measured in a browser before assigning a performance finding.

## Implemented P0/P1 reliability fix

Dispatch board driver/vehicle removal could be submitted repeatedly before the first response returned. `DispatchBoardPage` now uses a synchronous per-ride/resource guard, disables only the pending action and shows “Removing…” until the request and board refresh settle. Requests for a different resource remain independent.

Dispatch filters are now fully represented in the query string, including empty values, and parsed again on browser history navigation. This keeps filters, page, sort and date selection aligned with direct URLs and back/forward changes. Malformed IDs and pagination values resolve to safe defaults. A focused parser test covers restoration and invalid input.

Rider detail routes could also render an earlier rider’s response when navigating between IDs before the first request completed. The detail load now clears the prior rider, aborts on route change, and ignores completion after cleanup. The API forwards the abort signal to Axios. A focused API test verifies signal forwarding; page-level slow-response interaction coverage remains desirable.

Driver and vehicle detail pages had related stale load risks. Their profile and document views now discard prior state before loading, validate route IDs as positive safe integers, and ignore responses from earlier filter/route requests or after unmount. Route details similarly reject stale load results. These requests are protected by sequence guards; cancellation is not wired through every API yet.

The shell previously fetched notification count and feed on every pathname change and reset both to empty on any refresh failure. It now loads on authenticated user/tenant changes and refreshes once per minute; a failed refresh keeps the last known values. The selected navigation link now exposes `aria-current="page"`.

Dispatch previously passed all returned location snapshots into the static map, even when the captured timestamp was old, and repeated A–Z marker labels after 26 records. The map now includes only the first 26 current timestamps (within two minutes and not in the future); stale records remain visibly labeled, their speed/accuracy are suppressed, and their external map link is disabled. Counts and a note disclose the preview limit while the paginated dispatch list remains available. The freshness threshold matches the backend stale-trip operational metric.

The authenticated app previously had only an outer error boundary, so a page render exception replaced the entire router tree. The app shell now isolates route content in an error boundary keyed to the current path; the shell navigation remains available and changing routes resets the boundary.

Previously, backend organization/contact/contract/service-area APIs had no corresponding company-admin navigation or complete management screens. Added role-filtered Partners navigation, organization directory/contact workflows, contract management and service-area management. The screens use the existing generated DTOs and tenant-scoped endpoints. Lifecycle actions follow the backend status workflows; forms validate organization/contact email and URL, contact method, contract date relationships and required coverage details. Focused tests cover each screen's empty-list and create entry state, while mutation/error integration coverage remains open.

Ride detail loading now also ignores stale profile/support data after a route change or unmount. Location polling only applies results while the matching ride view remains active. Report export status polling is sequential and schedules the next poll only after the previous request settles.

The report page now ignores stale report responses after a report switch or unmount, clears mismatched prior results while loading, and associates persisted export-job state with the authenticated tenant/user key. A deferred-response test verifies an older report cannot replace the most recently selected report. Report-session switching should still be exercised in a browser with real authentication state.

## Findings and scores

No category is scored as final before completing screen review. Provisional overall admin assessment: 6.5/10, low confidence, based on route organization and automated baseline only. Navigation 7/10 provisional; error recovery 6/10 provisional; accessibility and performance unscored pending measurements. No compliance claim is made.

| Priority | Finding | Status |
|---|---|---|
| High | Verify every route audience and module gate against backend permissions, including direct URLs. | Open |
| Medium | Confirm long company navigation remains usable at laptop and tablet widths and with keyboard/screen reader. | Open |
| Medium | Audit search, pagination, sorting, filter persistence and tenant-scoped exports per list. | Open |
| Medium | Inspect reusable form/table/error patterns and guard against stale async results after tenant changes. | Open |
| Medium | Add page-level deferred-response tests for detail route changes and verify notification polling behavior. | Open |
| High | Validate all organization/contact/contract/service-area mutations and relationship invariants against backend integration tests; inspect dashboard metric drill-downs. | In progress |
