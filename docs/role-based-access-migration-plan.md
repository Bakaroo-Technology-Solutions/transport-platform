# Authorization Review and Permission-Based RBAC Migration Plan

**Target:** `transport-platform`, branch `role-based-access`, commit `4aef1f849ed8152b33ae26c46e5938b7c8a79844`  
**Reference:** `bingo-platform`, branch `functional-review`, commit `192011b`  
**Review date:** 2026-12-31

## Executive summary

The backend permission migration is implemented on `role-based-access`. Business-operation authorization now uses the centralized, database-backed permission catalog and explicit role grants; tenant/resource ownership, portal identity, client-channel, subscription, and module-entitlement checks remain independent policy boundaries. The frontend and mobile role guards remain presentation-level access controls and do not replace backend permission enforcement.

Permissions are the authorization contract, while roles remain tenant-scoped bundles of permissions. Existing role templates explicitly map legacy staff roles to the narrowest known equivalent permission grants; permission keys are never accepted from client claims or granted through wildcards or administrator fallbacks.

`ROLE_VIEWER` remains unassignable and has no permission grants. The organization-user template is limited to the organization portal operations documented in the permission catalog; it is not a tenant-wide staff role.

## Implemented permission catalog baseline

The centralized catalog and explicit templates are implemented in [`TransportPermission.java`](../backend/src/main/java/com/transportplatform/tms/features/role/domain/TransportPermission.java) and [`SystemRoleTemplate.java`](../backend/src/main/java/com/transportplatform/tms/features/role/domain/SystemRoleTemplate.java). Each catalog entry documents its domain, operation, business description, and sensitivity; the role templates explicitly enumerate grants without wildcards or administrator fallbacks. The catalog is exposed through the protected permission endpoints and displayed by the role-management UI.

This is the source of truth for permission keys and role grants. Backend business-operation guards use the catalogued `PERMISSION_<KEY>` authorities; remaining role checks are limited to identity classification and route/security boundaries. Tenant/resource ownership, client-channel restrictions, and subscription/module entitlements remain conjunctive with permissions.

## 1. Current Transport authorization

The subsections below document the pre-migration behavior and inventory used to preserve existing access.

### 1.1 Identity and role assignments

The fixed role catalog is `ROLE_PLATFORM_ADMIN`, `ROLE_TENANT_ADMIN`, `ROLE_DISPATCHER`, `ROLE_BILLING_ADMIN`, `ROLE_COMPLIANCE_ADMIN`, `ROLE_DRIVER`, `ROLE_RIDER`, `ROLE_GUARDIAN`, `ROLE_ORGANIZATION_USER`, and `ROLE_VIEWER` ([`RoleName.java`](../backend/src/main/java/com/transportplatform/tms/features/auth/domain/RoleName.java#L3-L13)). `AppUser` holds a set of roles and a tenant identifier; the initial schema persists assignments in `user_roles` ([`AppUser.java`](../backend/src/main/java/com/transportplatform/tms/features/auth/domain/AppUser.java#L125-L129), [`V1__data_initialization.sql`](../backend/src/main/resources/db/migration/V1__data_initialization.sql#L20-L40)).

Assignment paths include:

- Company application approval provisions an owner as tenant admin ([`AppUserTenantOwnerProvisioningService.java`](../backend/src/main/java/com/transportplatform/tms/features/companyapplication/application/AppUserTenantOwnerProvisioningService.java#L42-L60)).
- Platform-admin bootstrap assigns the platform role ([`PlatformAdminBootstrapRunner.java`](../backend/src/main/java/com/transportplatform/tms/features/auth/application/PlatformAdminBootstrapRunner.java#L54-L63)).
- Platform and tenant user-management APIs create/update users and accept role assignments; the service validates role/tenant combinations ([`UserManagementController.java`](../backend/src/main/java/com/transportplatform/tms/features/user/api/UserManagementController.java#L35-L89), [`UserManagementService.java`](../backend/src/main/java/com/transportplatform/tms/features/user/application/UserManagementService.java#L358-L383)).
- Demo data directly inserts role assignments ([`R__realistic_demo_data.sql`](../backend/src/main/resources/db/devdata/R__realistic_demo_data.sql#L36-L55)).

The user-management validator rejects `ROLE_VIEWER` as unavailable, prohibits tenant assignment of platform roles, and prevents combining driver/rider/guardian roles with each other or staff roles ([`UserManagementService.java`](../backend/src/main/java/com/transportplatform/tms/features/user/application/UserManagementService.java#L421-L458)). Preserve this restriction during migration; do not make a UI-only or seed-data path that bypasses it.

### 1.2 Backend request, controller, and service rules

`SecurityConfig` enables method security, uses stateless sessions, permits explicit public endpoints, and requires authentication otherwise. It also hardcodes path-to-role rules for platform, company, driver, rider/guardian, and organization routes ([`SecurityConfig.java`](../backend/src/main/java/com/transportplatform/tms/common/security/SecurityConfig.java#L25-L90)).

Representative method-level rules show that roles are currently the policy vocabulary:

- Platform administration: platform dashboard, SaaS plans/subscriptions, feature flags, and legal documents are platform-admin-only.
- Tenant operations: route, ride, recurrence, and dispatch management allow tenant admin or dispatcher.
- Billing: invoice, payment, receivables, and pricing operations allow tenant admin or billing admin.
- Fleet: vehicle operations allow tenant admin, dispatcher, or compliance admin.
- Audit: audit logs allow platform admin or tenant admin.
- User and role catalogs: user management has platform- and tenant-admin paths; role catalog methods split platform- and tenant-admin access.

Examples: [`RouteManagementController.java`](../backend/src/main/java/com/transportplatform/tms/features/route/api/RouteManagementController.java#L39-L150), [`DispatchManagementController.java`](../backend/src/main/java/com/transportplatform/tms/features/dispatch/api/DispatchManagementController.java#L40-L72), [`InvoiceManagementController.java`](../backend/src/main/java/com/transportplatform/tms/features/billing/api/InvoiceManagementController.java#L38-L43), [`VehicleManagementController.java`](../backend/src/main/java/com/transportplatform/tms/features/vehicle/api/VehicleManagementController.java#L33-L99), [`AuditLogController.java`](../backend/src/main/java/com/transportplatform/tms/features/audit/api/AuditLogController.java#L18-L19), and [`RoleCatalogController.java`](../backend/src/main/java/com/transportplatform/tms/features/role/api/RoleCatalogController.java#L21-L27).

Role checks are not a substitute for object authorization. Representative services add tenant/resource constraints: ride access queries by both ride ID and tenant ID, and driver portal access resolves the driver, ride, and route within the current tenant ([`RideAccessService.java`](../backend/src/main/java/com/transportplatform/tms/features/ride/application/RideAccessService.java#L30-L50), [`DriverPortalAccessService.java`](../backend/src/main/java/com/transportplatform/tms/features/driverportal/application/DriverPortalAccessService.java#L37-L60)). Preserve equivalent checks for every permission-protected operation.

### 1.3 JWT, session invalidation, and client-channel restrictions

`JwtAuthenticationFilter` reloads the current user and checks active status, tenant consistency, security version, current roles, password-change time, and tenant status; it also validates `X-Tenant-Id` and mandatory password/MFA actions ([`JwtAuthenticationFilter.java`](../backend/src/main/java/com/transportplatform/tms/common/security/JwtAuthenticationFilter.java#L55-L131)). Refresh-session revocation supports user, web-user, token-family, and tenant scopes ([`AuthSessionService.java`](../backend/src/main/java/com/transportplatform/tms/features/auth/application/AuthSessionService.java#L64-L83)); V9 added user and refresh-session security-version columns ([`V9__tenant_session_security_versions.sql`](../backend/src/main/resources/db/migration/V9__tenant_session_security_versions.sql#L2-L3)).

Driver, rider, and guardian accounts are mobile-only even if a manually created account has a mixed role set. Web login and refresh reject those accounts; the frontend redirects them away from web application routes. Supported user-management changes reject such mixed assignments, while the mobile app selects a workspace only when exactly one supported mobile role is present ([`AuthFacade.java`](../backend/src/main/java/com/transportplatform/tms/features/auth/application/AuthFacade.java#L239-L249), [`access.ts`](../frontend/src/features/auth/access.ts#L98-L100), [`ProtectedRoute.tsx`](../frontend/src/features/auth/routes/ProtectedRoute.tsx#L43-L46), [`mobile/src/auth/access.ts`](../mobile/src/auth/access.ts#L3-L28)).

These are channel/account invariants, not permission grants. Keep the web denial independent from permission evaluation; a future staff permission must not make a mobile-only account eligible for web access.

### 1.4 Tenant, subscription, and module boundaries

Tenant identity is checked in the JWT and authorization services. Resource queries must continue to constrain records to the current tenant and, for portal users, to the user’s own or linked resources.

`TenantModuleAccessFilter` maps request paths to hardcoded modules and checks the tenant’s enabled modules ([`TenantModuleAccessFilter.java`](../backend/src/main/java/com/transportplatform/tms/common/security/TenantModuleAccessFilter.java#L18-L50)). `TenantEntitlementService` evaluates subscription status/term and payment restrictions, including a limited recovery path ([`TenantEntitlementService.java`](../backend/src/main/java/com/transportplatform/tms/features/saas/application/TenantEntitlementService.java#L32-L51), [`TenantEntitlementService.java`](../backend/src/main/java/com/transportplatform/tms/features/saas/application/TenantEntitlementService.java#L80-L92)); user management separately checks capacity ([`UserManagementService.java`](../backend/src/main/java/com/transportplatform/tms/features/user/application/UserManagementService.java#L199-L214)). These entitlements are a separate policy dimension: a permission must not bypass a disabled module, an inactive subscription, a capacity limit, or the recovery-only allowlist.

### 1.5 Web and mobile restrictions

The web `ProtectedRoute` handles authentication, mobile-only accounts, required account actions, subscription recovery, allowed roles, custom authorization, and shell access ([`ProtectedRoute.tsx`](../frontend/src/features/auth/routes/ProtectedRoute.tsx#L43-L140)). `AppRouter` attaches guards to platform, company, and portal routes; shell navigation filters entries by roles and module access ([`AppRouter.tsx`](../frontend/src/app/router/AppRouter.tsx#L417-L418), [`appShellNavigation.tsx`](../frontend/src/app/layouts/appShellNavigation.tsx#L523-L546), [`appShellNavigation.tsx`](../frontend/src/app/layouts/appShellNavigation.tsx#L689-L714)).

Mobile role selection supports driver, guardian, and rider, and requires exactly one supported role to select a workspace ([`access.ts`](../mobile/src/auth/access.ts#L3-L28)). Client-side route/action visibility is usability only; the backend must independently authorize every API call.

### 1.6 Role-check search inventory

A read-only search of backend `src/main/java` for `@PreAuthorize`, `@PostAuthorize`, `@Secured`, `hasRole`, and `hasAnyRole` returned **60 unique Java files**. This counts source files, not policy rules, and includes some service-level annotations. The complete file list is:

- **Audit:** `features/audit/api/AuditLogController.java`
- **Billing:** `features/billing/api/adjustment/BillingAdjustmentController.java`, `features/billing/api/InvoiceManagementController.java`, `features/billing/api/PaymentManagementController.java`, `features/billing/api/PricingRuleManagementController.java`, `features/billing/api/ReceivablesManagementController.java`
- **Branding:** `features/branding/api/TenantBrandingController.java`, `features/branding/application/TenantBrandingService.java`
- **Common security:** `common/security/SecurityConfig.java`
- **Company application/dashboard:** `features/companyapplication/api/CompanyApplicationController.java`, `features/companydashboard/api/CompanyDashboardController.java`
- **Compliance:** `features/compliance/api/ComplianceManagementController.java`, `features/compliance/api/TenantTransportComplianceController.java`
- **Dispatch:** `features/dispatch/api/DispatchManagementController.java`
- **Driver:** `features/driver/api/DriverDocumentController.java`, `features/driver/api/DriverManagementController.java`
- **Driver earnings:** `features/driverearnings/api/DriverEarningsController.java`, `features/driverearnings/api/DriverPayoutController.java`
- **Driver portal:** `features/driverportal/api/DriverPortalController.java`, `features/driverportal/api/DriverPortalVehicleController.java`
- **Incident/legal:** `features/incident/api/IncidentManagementController.java`, `features/legal/api/PlatformLegalDocumentController.java`
- **Notifications:** `features/notification/api/NotificationCenterController.java`, `features/notification/api/NotificationTemplateManagementController.java`, `features/notification/api/PortalPushDeviceTokenController.java`, `features/notification/application/NotificationDeliveryEndpoint.java`
- **Organization:** `features/organization/api/ContractManagementController.java`, `features/organization/api/OrganizationContactController.java`, `features/organization/api/OrganizationManagementController.java`, `features/organization/api/ServiceAreaManagementController.java`
- **Organization portal/platform/privacy:** `features/organizationportal/api/OrganizationPortalController.java`, `features/platform/api/PlatformDashboardController.java`, `features/privacy/api/PrivacyRetentionController.java`
- **Reports:** `features/report/api/CompanyReportController.java`, `features/report/api/ReportExportController.java`
- **Rides/routes/events:** `features/ride/api/RecurringRideScheduleController.java`, `features/ride/api/RideManagementController.java`, `features/rideevent/api/RideEventController.java`, `features/route/api/RouteManagementController.java`
- **Riders/guardian portal:** `features/rider/api/GuardianManagementController.java`, `features/rider/api/RiderGuardianController.java`, `features/rider/api/RiderManagementController.java`, `features/riderguardianportal/api/PortalBillingDetailsController.java`, `features/riderguardianportal/api/RiderGuardianPortalController.java`
- **Roles/runtime/SaaS:** `features/role/api/RoleCatalogController.java`, `features/role/application/RoleCatalogService.java`, `features/runtime/api/RuntimeCapabilitiesController.java`, `features/saas/api/PlatformFeatureFlagController.java`, `features/saas/api/PlatformSubscriptionPlanController.java`, `features/saas/api/PlatformTenantSubscriptionController.java`
- **Settings/subscriptions/tenant/trip/user/vehicle:** `features/settings/api/CompanySettingsController.java`, `features/settings/api/TenantServiceConfigurationController.java`, `features/subscriptionbilling/api/CompanySubscriptionBillingController.java`, `features/subscriptionbilling/api/PlatformSubscriptionBillingController.java`, `features/tenant/api/TenantController.java`, `features/tripevidence/api/TripEvidenceController.java`, `features/user/api/UserManagementController.java`, `features/user/application/UserManagementService.java`, `features/vehicle/api/VehicleDocumentController.java`, `features/vehicle/api/VehicleManagementController.java`

A separate literal `RoleName` reference search returned **37 unique Java files**. These references include models, requests, bootstrap code, and catalogs as well as enforcement, so they are not all authorization rules:

- `common/security/AuthenticatedUser.java`, `common/security/JwtAuthenticationFilter.java`
- `features/audit/application/AuditLogService.java`
- `features/auth/application/AuthFacade.java`, `features/auth/application/DeploymentPlatformAdminBootstrapService.java`, `features/auth/application/MfaService.java`, `features/auth/application/PlatformAdminBootstrapRunner.java`, `features/auth/domain/AppUser.java`, `features/auth/domain/AppUserRepository.java`, `features/auth/domain/RoleName.java`
- `features/billing/application/BillingAccessService.java`
- `features/companyapplication/application/AppUserTenantOwnerProvisioningService.java`
- `features/companydashboard/application/CompanyDashboardService.java`
- `features/compliance/application/ComplianceAccessService.java`, `features/compliance/application/TenantTransportComplianceService.java`
- `features/driver/application/DriverAccessService.java`
- `features/driverearnings/application/DriverEarningsService.java`
- `features/incident/application/IncidentAccessService.java`
- `features/notification/application/NotificationAccessService.java`, `features/notification/application/NotificationEventService.java`
- `features/organization/application/OrganizationAccessService.java`
- `features/portalaccess/application/PortalAccessService.java`
- `features/report/application/ReportAccessService.java`, `features/report/application/ReportExportService.java`
- `features/ride/application/RideAccessService.java`
- `features/rider/application/GuardianAccessService.java`, `features/rider/application/RiderAccessService.java`
- `features/role/application/RoleCatalogService.java`
- `features/route/application/RouteAccessService.java`
- `features/settings/application/CompanySettingsService.java`, `features/settings/application/TenantServiceConfigurationService.java`
- `features/tenant/application/TenantResourceProvisioningService.java`
- `features/user/api/request/UserUpsertRequest.java`, `features/user/api/UserManagementController.java`, `features/user/application/UserManagementService.java`, `features/user/application/UserSpecifications.java`
- `features/vehicle/application/VehicleAccessService.java`

Frontend role-dependent sources include the central route/access helpers and navigation plus `features/users/components/UserUpsertDialog.tsx`, `features/users/pages/UserManagementPage.tsx`, `features/auth/context/AuthContext.tsx`, `features/rides/pages/RideDetailsPage.tsx`, and `features/rider-guardian-portal/components/RiderGuardianPortalLayout.tsx`. Their role use may drive UX or data shaping; verify each against backend authorization rather than treating it as a security boundary.

## 2. Bingo reference patterns to transfer

The Bingo implementation is a structural reference, not a Transport permission catalog:

- `StaffPermission` is a discrete permission catalog with domain, description, and sensitivity metadata ([`StaffPermission.java`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-backend/src/main/java/com/bakaroo/bingo/backend/feature/auth/permission/StaffPermission.java#L3-L82)).
- `StaffRole` stores a permission set; templates provide predefined bundles ([`StaffRole.java`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-backend/src/main/java/com/bakaroo/bingo/backend/feature/auth/permission/StaffRole.java#L48-L62), [`StaffRoleTemplate.java`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-backend/src/main/java/com/bakaroo/bingo/backend/feature/auth/permission/StaffRoleTemplate.java#L7-L65)).
- RBAC migrations separate permissions, roles, role grants, and user-role assignments with relational constraints ([`V152.1__introduce_staff_permission_roles.sql`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-backend/src/main/resources/db/migration/history-release/V152.1__introduce_staff_permission_roles.sql#L1-L35)). Those Bingo tables do **not** contain a tenant column; Transport must add and enforce tenant scope rather than copy this global schema.
- Bingo’s `JwtAuthenticationFilter` reloads the principal, checks the token against the user’s current security-token version and account status, and uses authorities from the reloaded principal rather than trusting token role claims ([`JwtAuthenticationFilter.java`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-backend/src/main/java/com/bakaroo/bingo/backend/feature/auth/security/JwtAuthenticationFilter.java#L43-L58), [`JwtAuthenticationFilter.java`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-backend/src/main/java/com/bakaroo/bingo/backend/feature/auth/security/JwtAuthenticationFilter.java#L96-L116)). The filter itself does not establish staff identity; the transactional authorization service separately checks staff identity, active status, token version, and active role grants inside a transaction ([`TransactionalStaffAuthorizationService.java`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-backend/src/main/java/com/bakaroo/bingo/backend/feature/auth/service/TransactionalStaffAuthorizationService.java#L18-L54)).
- Role assignment requests capture proposed/expected snapshots, validate stale state, require an independent reviewer for sensitive access, and record decisions ([`StaffRoleAccessRequestService.java`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-backend/src/main/java/com/bakaroo/bingo/backend/feature/auth/service/StaffRoleAccessRequestService.java#L64-L158), [`StaffRoleAccessRequestService.java`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-backend/src/main/java/com/bakaroo/bingo/backend/feature/auth/service/StaffRoleAccessRequestService.java#L176-L255)). Bingo’s V159 migration records requesters, targets, approvers, state/version, and prior/expected/proposed role and permission snapshots, with requester/target/approver separation ([`V159__add_staff_role_delegation_and_approval.sql`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-backend/src/main/resources/db/migration/common/V159__add_staff_role_delegation_and_approval.sql#L25-L62)). Bingo requires approval when assigning its system-admin role or sensitive permissions; its sensitive permission names and exact business thresholds are not portable. Its role service rejects directly adding sensitive permissions to a role ([`StaffRoleService.java`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-backend/src/main/java/com/bakaroo/bingo/backend/feature/auth/service/StaffRoleService.java#L143-L148), [`StaffRoleService.java`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-backend/src/main/java/com/bakaroo/bingo/backend/feature/auth/service/StaffRoleService.java#L278-L290)).
- The role controller gates role operations, including stricter authority combinations for approval ([`StaffRoleController.java`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-backend/src/main/java/com/bakaroo/bingo/backend/feature/auth/controller/StaffRoleController.java#L44-L131)).
- `StaffRolesPage` gates role CRUD, groups permission selections by domain, uses expected role versions for edits, and disables non-delegable/sensitive permission checkboxes. Role assignment and approval are presented as a separate access-request workflow ([`StaffRolesPage.tsx`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-admin/src/features/adminUsers/StaffRolesPage.tsx#L120-L200), [`StaffRolesPage.tsx`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-admin/src/features/adminUsers/StaffRolesPage.tsx#L338-L400), [`StaffRolesPage.tsx`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-admin/src/features/adminUsers/StaffRolesPage.tsx#L683-L799)).
- Protected routes and navigation entries also declare permissions, but remain UX controls ([`ProtectedRoute.tsx`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-admin/src/routes/ProtectedRoute.tsx#L112-L128), [`adminNavigation.ts`](https://github.com/Bakaroo-Technology-Solutions/bingo-platform/blob/functional-review/bingo-admin/src/components/adminNavigation.ts#L65-L82)).

Adopt the catalog/role/template structure, server-side checks, tenant-scoped assignments, independent approvals for sensitive grants, and audit history. Do **not** copy Bingo’s game, player, wallet, payment-gateway, or other domain permissions into Transport. Its 79 permission keys and templates encode Bingo-specific workflows.

## 3. Initial proposed catalog (superseded by the implemented catalog)

The key names and examples in this section were the initial review proposal and are retained as historical context only. Use the implemented `TransportPermission` catalog linked above for current keys, operation descriptions, sensitivity metadata, and the complete explicit role-to-permission mapping.

| Domain | Example permission keys | Scope / invariant |
|---|---|---|
| Platform | `platform.tenants.read`, `platform.tenants.manage`, `platform.users.read`, `platform.users.manage`, `platform.roles.assign`, `platform.subscriptions.manage`, `platform.modules.manage` | Platform-wide operations only; never inferred from tenant admin. |
| Tenant configuration | `tenant.settings.read`, `tenant.settings.manage` | Current tenant only. |
| User administration | `tenant.users.read`, `tenant.users.create`, `tenant.users.update`, `tenant.users.disable` | Current tenant; preserve user capacity and role/tenant validation. |
| Roles and grants | `tenant.roles.read`, `tenant.roles.manage`, `tenant.roles.assign`, `tenant.roles.request_sensitive`, `tenant.roles.approve_sensitive` | Current tenant; requesting a sensitive grant must not imply approval. No self-grant or cross-tenant assignment. |
| Dispatch and routes | `dispatch.rides.read`, `dispatch.rides.manage`, `dispatch.rides.assign`, `dispatch.routes.read`, `dispatch.routes.manage`, `dispatch.schedule.manage` | Current tenant and permitted operational records. |
| Fleet | `fleet.vehicles.read`, `fleet.vehicles.manage`, `fleet.documents.manage` | Current tenant; resource ownership and lifecycle validations remain. |
| Compliance | `compliance.records.read`, `compliance.records.manage`, `compliance.audit.read` | Current tenant; sensitive evidence/export actions may require separate grants. |
| Billing | `billing.invoices.read`, `billing.invoices.manage`, `billing.payments.manage`, `billing.receivables.manage`, `billing.pricing.manage`, `billing.reports.export` | Current tenant; not a subscription/module bypass. |
| Portal self-service | `portal.driver.assignments.read`, `portal.driver.assignments.update`, `portal.rider.trips.read`, `portal.guardian.trips.read` | Own driver assignments, own rider records, or guardian-linked riders only. |
| Organization | `organization.records.read`, `organization.requests.manage` | Organization-linked records only; grant actions only after endpoint behavior is catalogued. |
| Reporting and audit | `reports.operational.read`, `reports.financial.read`, `reports.export`, `audit.tenant.read`, `audit.platform.read` | Tenant or platform scope as defined; exports may be separately controlled. |

Keep permissions fine-grained enough to separate read from mutation and normal assignment from sensitive assignment. Do not encode tenant IDs, resource IDs, or subscription state into role grants; resolve those as runtime scope/entitlement predicates.

### Historical coarse permission-to-role mapping

The following table captures the pre-implementation review mapping, not current template grants. A `TBD` entry intentionally received no automatic grant at that stage.

| Permission key | Default grant | Scope / condition |
|---|---|---|
| `platform.tenants.read` | `ROLE_PLATFORM_ADMIN` | Platform-wide |
| `platform.tenants.manage` | `ROLE_PLATFORM_ADMIN` | Platform-wide; sensitive changes require the approval policy |
| `platform.users.read` | `ROLE_PLATFORM_ADMIN` | Platform user-management endpoints only |
| `platform.users.manage` | `ROLE_PLATFORM_ADMIN` | Platform user-management endpoints only; target tenant and account-type validation still apply |
| `platform.roles.assign` | `ROLE_PLATFORM_ADMIN` | Platform assignment endpoints only; no self-approval |
| `platform.subscriptions.manage` | `ROLE_PLATFORM_ADMIN` | Subscription administration, not tenant invoice/payment access |
| `platform.modules.manage` | `ROLE_PLATFORM_ADMIN` | Platform feature/module configuration |
| `tenant.settings.read` | `ROLE_TENANT_ADMIN` | Current tenant |
| `tenant.settings.manage` | `ROLE_TENANT_ADMIN` | Current tenant |
| `tenant.users.read` | `ROLE_TENANT_ADMIN` | Current tenant |
| `tenant.users.create` | `ROLE_TENANT_ADMIN` | Current tenant; enforce capacity and account-role constraints |
| `tenant.users.update` | `ROLE_TENANT_ADMIN` | Current tenant |
| `tenant.users.disable` | `ROLE_TENANT_ADMIN` | Current tenant; sensitive action audit/approval policy applies |
| `tenant.roles.read` | `ROLE_TENANT_ADMIN` | Current tenant |
| `tenant.roles.manage` | `ROLE_TENANT_ADMIN` | Current tenant and permission-catalog allowlist |
| `tenant.roles.assign` | `ROLE_TENANT_ADMIN` | Current tenant; only non-sensitive grants |
| `tenant.roles.request_sensitive` | `ROLE_TENANT_ADMIN` | Creates a request only; never activates the requested grant |
| `tenant.roles.approve_sensitive` | No role-template default; explicit designated approver grant | Current tenant; independent reviewer, never requester |
| `dispatch.rides.read` | `ROLE_TENANT_ADMIN`, `ROLE_DISPATCHER` | Current tenant; resource scope enforced |
| `dispatch.rides.manage` | `ROLE_TENANT_ADMIN`, `ROLE_DISPATCHER` | Current tenant; preserve existing ride workflow rules |
| `dispatch.rides.assign` | `ROLE_TENANT_ADMIN`, `ROLE_DISPATCHER` | Current tenant; assignment/driver constraints still apply |
| `dispatch.routes.read` | `ROLE_TENANT_ADMIN`, `ROLE_DISPATCHER` | Current tenant |
| `dispatch.routes.manage` | `ROLE_TENANT_ADMIN`, `ROLE_DISPATCHER` | Current tenant |
| `dispatch.schedule.manage` | `ROLE_TENANT_ADMIN`, `ROLE_DISPATCHER` | Current tenant; preserve recurring-schedule rules |
| `fleet.vehicles.read` | `ROLE_TENANT_ADMIN`, `ROLE_DISPATCHER`, `ROLE_COMPLIANCE_ADMIN` | Current tenant |
| `fleet.vehicles.manage` | `ROLE_TENANT_ADMIN`, `ROLE_DISPATCHER`, `ROLE_COMPLIANCE_ADMIN` | Current tenant |
| `fleet.documents.manage` | `ROLE_TENANT_ADMIN`, `ROLE_DISPATCHER`, `ROLE_COMPLIANCE_ADMIN` | Current tenant; verify method-level legacy grants before cutover |
| `compliance.records.read` | `ROLE_TENANT_ADMIN`, `ROLE_COMPLIANCE_ADMIN` | Current tenant; verify exact endpoint grants |
| `compliance.records.manage` | `ROLE_TENANT_ADMIN`, `ROLE_COMPLIANCE_ADMIN` | Current tenant; verify exact endpoint grants and audit requirements |
| `billing.invoices.read` | `ROLE_TENANT_ADMIN`, `ROLE_BILLING_ADMIN` | Current tenant |
| `billing.invoices.manage` | `ROLE_TENANT_ADMIN`, `ROLE_BILLING_ADMIN` | Current tenant |
| `billing.payments.manage` | `ROLE_TENANT_ADMIN`, `ROLE_BILLING_ADMIN` | Current tenant |
| `billing.receivables.manage` | `ROLE_TENANT_ADMIN`, `ROLE_BILLING_ADMIN` | Current tenant |
| `billing.pricing.manage` | `ROLE_TENANT_ADMIN`, `ROLE_BILLING_ADMIN` | Current tenant |
| `billing.reports.export` | `ROLE_TENANT_ADMIN`, `ROLE_BILLING_ADMIN` | Current tenant; keep export audit and privacy controls |
| `portal.driver.assignments.read` | `ROLE_DRIVER` | Only the authenticated driver’s assignments |
| `portal.driver.assignments.update` | `ROLE_DRIVER` | Only permitted status/evidence actions on the authenticated driver’s assignments |
| `portal.rider.trips.read` | `ROLE_RIDER` | Only the authenticated rider’s records |
| `portal.guardian.trips.read` | `ROLE_GUARDIAN` | Only records for riders linked to the authenticated guardian |
| `organization.records.read` | `TBD` | Organization-linked scope only; do not grant based solely on `ROLE_ORGANIZATION_USER` |
| `organization.requests.manage` | `TBD` | No automatic grant until request actions and organization membership rules are catalogued |
| `reports.operational.read` | `TBD` | Map each report to its existing controller/service role and tenant scope |
| `reports.financial.read` | `TBD` | Map each report to its existing controller/service role and tenant scope |
| `reports.export` | `TBD` | Do not infer export rights from report-view rights |
| `audit.tenant.read` | `ROLE_TENANT_ADMIN` | Current tenant only |
| `audit.platform.read` | `ROLE_PLATFORM_ADMIN` | Platform scope; tenant audit access remains separately constrained |

## 4. Role-to-permission matrix

This is the coarse legacy-access review matrix, not a complete list of current permission keys. The exact implemented grants are explicitly listed in `SystemRoleTemplate`; `Y` means the broad capability may be granted at the role’s stated scope; `TBD` and `—` are historical review markers. Every grant remains subject to tenant/resource ownership, channel rules, and subscription/module entitlements.

| Existing role | Platform operations | Tenant config | Tenant users / roles | Dispatch / routes | Fleet / compliance | Billing | Portal self-service | Organization records | Reporting / audit |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `ROLE_PLATFORM_ADMIN` | Y | — | Platform-scoped user/role endpoints only | — | — | Platform subscription controls, not tenant billing by implication | — | — | Platform audit |
| `ROLE_TENANT_ADMIN` | — | Y | Y, current tenant | Y, current tenant | Y, current tenant | Y, current tenant | — | — | Tenant audit; tenant reports |
| `ROLE_DISPATCHER` | — | — | — | Y, current tenant | Existing vehicle/document operations only | — | — | — | Operational reports only if current endpoint permits |
| `ROLE_BILLING_ADMIN` | — | — | — | — | — | Y, current tenant | — | — | Financial reports only if current endpoint permits |
| `ROLE_COMPLIANCE_ADMIN` | — | — | — | — | Y, current tenant | — | — | — | Compliance reports only if current endpoint permits |
| `ROLE_DRIVER` | — | — | — | — | — | — | Own assignments and permitted driver updates | — | — |
| `ROLE_RIDER` | — | — | — | — | — | — | Own trips / self-service only | — | — |
| `ROLE_GUARDIAN` | — | — | — | — | — | — | Linked rider trips / self-service only | — | — |
| `ROLE_ORGANIZATION_USER` | — | — | — | — | — | — | — | Organization portal trip, profile, contract, invoice, and payment access | — |
| `ROLE_VIEWER` | — | — | — | — | — | — | — | — | —; unassignable with an empty template |

### Matrix constraints and migration caveats

1. The matrix preserves the explicitly observed controller groupings: route/ride/dispatch for tenant admin and dispatcher; billing for tenant admin and billing admin; vehicle operations for tenant admin, dispatcher, and compliance admin; audit for platform or tenant admin. Validate each endpoint/method before creating the migration mapping.
2. `ROLE_PLATFORM_ADMIN` must not automatically receive tenant-level billing, portal, or organization access. Continue to enforce the existing platform-vs-tenant route split and tenant context.
3. `ROLE_ORGANIZATION_USER` receives only the organization portal permissions explicitly enumerated in its template; organization membership and resource scope remain independently enforced.
4. `ROLE_VIEWER` exists in the enum and demo rows but is rejected by user-management validation. Its implemented template is non-assignable and empty; do not activate it or convert it into a broad read-all role.
5. Multi-role sets are currently supported for ordinary staff users. Effective permissions may be the union of each active role’s grants, but only within the same tenant and after account/client invariants. Do not allow mixed mobile/staff grants to bypass the mobile-only web restriction.
6. This matrix does not grant access just because an application route or navigation item is visible. Backend permission and ownership checks are authoritative.

## 5. Migration plan

### Phase 0 — Inventory and freeze current behavior

- Build a route-to-controller-to-service-to-frontend/mobile inventory for every authenticated endpoint, including path matcher, method annotation, service-level role/ownership check, and module/entitlement rule.
- Record currently assignable role combinations and resolve persisted `ROLE_VIEWER` assignments, organization-user scope, and any demo-only role data.
- Create representative accounts for every supported role and multi-role combination. Capture allowed and denied behaviors for tenant A/B, own/other resource, web/mobile, subscription state, and module state.
- Identify every role check and every check that is actually ownership, client-channel, support, or entitlement policy; only the first category should migrate to permissions.

**Gate:** approved baseline access matrix; no undocumented endpoint or role combination is presumed safe to grant.

### Phase 1 — Introduce tenant-scoped permission data

- Add a permission catalog, role, role-permission, and user-role assignment model with foreign keys and tenant scope for tenant-defined roles. Keep platform roles separate or explicitly marked as platform-scoped.
- Add immutable permission key identifiers and metadata for domain, description, sensitivity, and lifecycle. Do not use display names as authorization identifiers.
- Seed only the proposed catalog keys needed by inventoried endpoints. Define default templates corresponding to the existing roles; keep custom role creation constrained to the approved catalog and tenant.
- Migrate legacy role assignments into matching templates and preserve assignment provenance. Do not broaden grants for unavailable or ambiguous roles.

**Gate:** a deterministic role-to-permission migration report shows every existing user, effective grant set, tenant, and any unresolved/blocked mapping.

### Phase 2 — Enforce permissions on the backend

- Add a single authorization service/policy helper for permission checks, with explicit tenant and resource-scope parameters. Use method-level checks for endpoint capabilities and service-level checks for sensitive writes and ownership-sensitive actions.
- Revalidate active user, tenant, effective permissions, and resource ownership in the transaction for high-impact writes; avoid trusting only JWT permission claims.
- Keep tenant/module/subscription checks independent and conjunctive with permissions.
- During transition, run legacy role and permission checks in shadow/compare mode. Establish parity tests before making permission checks authoritative. Do not use a permissive “old role OR new permission” fallback, which can create privilege expansion.
- Remove a legacy role guard only after tests demonstrate the new permission policy has the same or narrower allowed set and all object-scope checks remain.

**Gate:** for each role/tenant/resource test case, permission enforcement matches the frozen behavior; all cross-tenant and unauthorized-object cases deny.

### Phase 3 — Role assignment, approval, and audit

- Separate `assign` from `approve` permissions. A requester must not approve their own request; approvals for sensitive access require an independent reviewer with explicit approval authority.
- Require approval for platform-admin assignment, cross-tenant scope, sensitive role/permission grants, broad user administration, or any high-impact permission designated by the Transport risk review. Do not assume Bingo’s exact approval threshold applies.
- Persist request ID, target, tenant, proposed and expected role/grant snapshots, requester, reviewer, decision, reason, timestamps, expiry, and resulting grant version. Reject stale or superseded requests and re-check all authorization/tenant conditions in the approval transaction.
- Write append-only audit events for role/grant creation or edits, assignment requests, approval/rejection, revocation, and failed sensitive attempts. Restrict audit read/export separately.
- Prevent self-escalation, cross-tenant target changes, permission changes outside the catalog, and assignment to roles unavailable to the target’s account type.

**Gate:** tests prove independent approval, stale-snapshot rejection, no self-approval, tenant isolation, and complete audit records.

### Phase 4 — Web and mobile parity

- Derive route, navigation, and action affordances from the effective permission view rather than duplicating role logic. Keep frontend checks as UX, not enforcement.
- Preserve `ProtectedRoute` account-action and subscription recovery behavior, the mobile-only web denial, and the single-mobile-role workspace rule.
- For mobile, return only the driver/rider/guardian capabilities relevant to the authenticated account and its own/linked resources. Do not expose a mobile workspace merely because a permission exists.
- Ensure direct URL/API attempts are denied even when navigation is hidden or stale.

**Gate:** web/mobile screen access, backend endpoints, and role matrices agree for each frozen scenario.

### Phase 5 — Invalidation, rollout, and operations

- On assignment changes, invalidate affected sessions by advancing the user security version and revoking applicable refresh-session families. On a role’s grants changing, invalidate or version every member’s effective authorization cache/session.
- If permissions are cached, key entries by user, tenant, and role/catalog version; use bounded expiry and explicit eviction on role, assignment, account, and tenant changes.
- Keep current-user/status/tenant checks at request time. Never use long-lived JWT role/permission claims as the only source of truth.
- Roll out with metrics for authorization denials and legacy-vs-permission mismatches, without logging sensitive payloads. Treat any unexpected grant or cross-tenant success as a stop-ship issue.
- Provide a reversible migration: retain legacy role data and assignment audit until parity, rollback, and data reconciliation windows close.

**Final gate:** no unreviewed privilege expansion, expected existing access preserved, all new restrictions explained, and audit/invalidation verified.

## 6. Required validation cases

- Each role’s permitted and denied operations, including combinations of tenant roles and all ambiguous legacy assignments.
- Tenant A user accessing tenant B resources, role catalogs, users, invoices, routes, vehicles, portal records, or exports.
- Driver/rider/guardian web login, refresh, workspace, and direct endpoint attempts, including manually constructed mixed-role accounts.
- Own versus other driver/rider/guardian records; guardian-to-linked and guardian-to-unlinked rider records.
- Role grant, role removal, role edit, user disable, tenant suspension, and subscription/module changes against existing access tokens and refresh sessions.
- Disabled module, expired/restricted subscription, recovery-only endpoint, user capacity, and plan/tenant boundary.
- Sensitive role request/approval with requester=reviewer, stale target state, changed proposed permissions, cross-tenant target, denied request, and audit evidence.
- Frontend hidden navigation/direct-route attempts and backend API requests with manipulated client state.

## 7. Baseline review limits

- The inventory is a record of the pre-migration enforcement mechanisms, not a statement that the current backend still uses those role guards.
- `ROLE_VIEWER` remains unassignable and has no grants. Organization portal identity remains separate from configurable staff permissions.
- Permission revocation is enforced from current database assignments on each request; sensitive writes additionally revalidate in the transaction. Role and assignment changes revoke affected sessions.

## Implemented database-backed RBAC foundation

Flyway V34 (`V34__introduce_database_driven_staff_rbac.sql`) adds normalized `permissions`, `roles`, `role_permissions`, `user_role_assignments`, `role_assignment_requests`, and `role_assignment_audit_history` tables, plus `rbac_migration_preflight`. It adds foreign keys, uniqueness constraints, scope checks, and indexes without modifying or dropping `user_roles`; the assignment-to-user composite foreign key also prevents a tenant assignment from targeting a user in another tenant. Migration backfill is duplicate-safe and copies only existing platform and tenant staff roles; driver, rider, guardian, organization-user, and viewer identity roles remain outside configurable staff assignments. V35 adds role-definition change summaries to the audit history and maps persisted legacy reason codes to the standardized reason catalog.

`RbacCatalogBootstrapService` synchronizes permission metadata and the explicit staff templates into the database, provisions tenant-scoped templates, checks preflight results, and reconciles legacy staff assignments. Legacy role storage remains available for compatibility and recovery; this foundation does not claim that all legacy guards have been replaced.

`JwtAuthenticationFilter` adds `PERMISSION_<KEY>` authorities from active assignments on active roles and active permission records. JWTs contain no permission claims. Role authorities remain for identity classification and security boundaries, not as business-operation fallbacks. Assignability controls new grants, not effective permissions already granted. `StaffRbacController` and `PlatformStaffRbacController` expose scoped permission and role catalogs, role details and updates, assigned-user lists, bulk assignment, revocation, effective-permission lookup, role/user assignment history, and assignment-request review/cancellation. Custom-role updates use locked role versions; role creation/update and all assignment changes are audited. Tenant-defined roles and tenant assignments are checked against the actor's current tenant; tenant administrators cannot address platform roles or another tenant's roles. Custom roles exclude platform-administration, subscription-management, feature-flag, and portal identity domains.

`EffectivePermissionService` is the shared source for request authentication and token-response authorities. `TransactionalStaffAuthorizationService` revalidates sensitive financial, approval, administrative, document, compliance, assignment, and user-management writes against locked database permission rows, so concurrent assignment, role, or permission revocation cannot race those guarded transactions. Background subscription work uses separate worker entry points rather than request-principal authorization.

Assignment changes use `NEW_EMPLOYEE`, `JOB_ROLE_CHANGE`, `TEMPORARY_ACCESS`, `RESPONSIBILITY_CHANGE`, `ACCESS_CORRECTION`, `SECURITY_REMEDIATION`, `OFFBOARDING`, or `OTHER` (with required explanation for `OTHER`). Platform-role grants and assignments to roles containing non-standard sensitive permissions require independent review; requester and target cannot approve or reject their request, and the target/role versions are rechecked before approval. Role assignment and revocation use separate permissions; delegation is limited to permissions currently held by the actor, and self-assignment is denied. Final active platform/tenant administrator continuity checks prevent lockout. Legacy user-management role changes and tenant-owner provisioning dual-write normalized staff assignments; additions of sensitive roles through existing user-update endpoints are rejected so they cannot bypass the approval workflow.

Legacy `user_roles` data remains intentionally retained for compatibility and recovery. Validate both V34 backfill and V35 reason-code/audit-column changes against MySQL before rollout, including transaction locking and migration recovery.
