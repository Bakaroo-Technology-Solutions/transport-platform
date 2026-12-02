# Tenant Service Profiles

Tenant service profiles let one transport-platform deployment support DSS, Medicaid/NEMT, school, senior, healthcare, community, and general transportation tenants. Profiles are tenant data, not tenant-specific code or Cumberland County rules.

## Configuration and access

Tenant administrators manage the profile from **Company Settings → Transportation service profile**. The settings API is `GET/PUT /company/settings/service-profile`; both endpoints are tenant-scoped and require the tenant-admin role. Updates are validated against the tenant's subscription entitlements and recorded in the existing audit log with old and new configuration snapshots.

The saved configuration covers:

- Service profile, entitled application modules, and service types
- Rider, guardian, and dispatcher booking; trip approval; Medicaid eligibility policy
- Funding sources, required rider information, trip purposes, and billing models
- Operating days and hours, date-specific holidays, notification channels
- Driver compliance requirements and report preferences

Runtime tenant capabilities expose the service profile and booking choices needed by client applications. Runtime module access is the intersection of subscription feature flags and tenant-selected modules. Authorization and policy checks remain on the backend; client-side visibility is not an access-control boundary.

## Backward-compatible defaults

Tenants without a saved service profile continue to use legacy-compatible defaults: all existing service types, modules, billing models, and reports remain enabled; dispatcher-created bookings remain enabled; rider and guardian self-service booking remains disabled; and no additional rider fields, purposes, funding sources, operating-hour restrictions, or holidays are required.

The Flyway migration `V31__tenant_service_profiles.sql` adds the dedicated tenant configuration table and nullable ride, recurring-schedule, and rider fields. Existing rows are not rewritten; the application supplies the compatibility defaults until an administrator saves a profile.

## Backend enforcement

Tenant configuration is checked at server-side operations, including module access, company ride create/update, recurring schedule creation and generation, rider/guardian booking, required rider information, Medicaid/NEMT eligibility, configured schedules, report access, notification delivery, and driver-document requirements. Recurring instances generated under a trip-approval policy remain in `REQUESTED` until they pass the review workflow.

Medicaid eligibility is a tenant-admin-maintained verification flag and an eligibility-through date protected with the existing PHI converters. It is not an automated Medicaid eligibility lookup or an external verification guarantee. A configured NEMT booking is rejected unless the rider is marked verified through the trip date.

Only tenant administrators can change Medicaid eligibility values; dispatchers may continue updating unrelated rider details when those values are unchanged. Eligibility values are redacted in audit snapshots while changed-field names remain traceable. NEMT eligibility is checked for both outbound and return pickup dates. Portal round trips are validated and split transactionally into independently dispatched linked legs, carrying the trip purpose and funding source to the return leg. Tenant report preferences and driver-document requirements are applied per tenant during report access and compliance synchronization.

The rider and guardian mobile booking routes are available in their navigation, while tenant booking policies are checked by the backend. An explicitly empty billing-model selection remains empty in ride and recurring-ride forms; legacy billing choices are used only when no tenant list is supplied.

## Current supported options and limitations

- Notification delivery currently supports `IN_APP` and `EMAIL`. SMS and WhatsApp are not selectable because delivery implementations are not available.
- Operating hours are local clock times by day of week. An empty schedule means unrestricted operating hours; holidays are configured as explicit calendar dates.
- Trip approval is a workflow gate: a trip must enter `PENDING_REVIEW` before it can be scheduled.
- Profile configuration does not itself constitute RFP compliance, regulatory certification, Medicaid verification, or a contractual commitment.

## Verification

Backend policy, ride, recurring-schedule, rider, and portal tests are run with Maven's targeted `-Dtest` selector. Frontend and mobile TypeScript checks are `npm --prefix frontend run typecheck` and `npm --prefix mobile run typecheck`. API contract changes must be regenerated for both clients with `node scripts/sync-api-contracts.mjs --clean`.
