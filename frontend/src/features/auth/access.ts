import type { AuthSession } from "./types";

export type PrivateAppScope =
  | "platform"
  | "company"
  | "driver"
  | "rider"
  | "organization";

const canonicalRoleAliases: Record<string, string[]> = {
  ROLE_PLATFORM_ADMIN: ["ROLE_PLATFORM_ADMIN", "PLATFORM_ADMIN", "SUPER_ADMIN"],
  ROLE_TENANT_ADMIN: ["ROLE_TENANT_ADMIN", "COMPANY_ADMIN", "COMPANY_OWNER"],
  ROLE_DISPATCHER: ["ROLE_DISPATCHER", "DISPATCHER"],
  ROLE_BILLING_ADMIN: ["ROLE_BILLING_ADMIN", "BILLING_ADMIN"],
  ROLE_COMPLIANCE_ADMIN: ["ROLE_COMPLIANCE_ADMIN", "COMPLIANCE_ADMIN"],
  ROLE_DRIVER: ["ROLE_DRIVER", "DRIVER"],
  ROLE_RIDER: ["ROLE_RIDER", "RIDER"],
  ROLE_GUARDIAN: ["ROLE_GUARDIAN", "GUARDIAN"],
  ROLE_ORGANIZATION_USER: ["ROLE_ORGANIZATION_USER", "ORGANIZATION_USER"],
  ROLE_VIEWER: ["ROLE_VIEWER", "VIEWER"],
};

export const PLATFORM_WORKSPACE_PERMISSIONS = [
  "PLATFORM_DASHBOARD_VIEW",
  "PLATFORM_TENANT_VIEW",
  "COMPANY_APPLICATION_VIEW",
  "PLATFORM_USER_VIEW",
  "ROLE_VIEW",
  "SUBSCRIPTION_PLAN_VIEW",
  "PRIVACY_RETENTION_VIEW",
  "PLATFORM_LEGAL_DOCUMENT_VIEW",
  "SUBSCRIPTION_BILLING_VIEW",
  "TENANT_SUBSCRIPTION_VIEW",
  "FEATURE_FLAG_VIEW",
  "AUDIT_LOG_VIEW",
  "PLATFORM_TRANSPORT_COMPLIANCE_VIEW",
  "NOTIFICATION_DELIVERY_HEALTH_VIEW",
] as const;

export const COMPANY_WORKSPACE_PERMISSIONS = [
  "DASHBOARD_VIEW",
  "NOTIFICATION_VIEW",
  "RIDER_VIEW",
  "GUARDIAN_VIEW",
  "DRIVER_VIEW",
  "VEHICLE_VIEW",
  "RIDE_VIEW",
  "RECURRING_RIDE_VIEW",
  "DISPATCH_BOARD_VIEW",
  "ROUTE_VIEW",
  "ORGANIZATION_VIEW",
  "CONTRACT_VIEW",
  "SERVICE_AREA_VIEW",
  "PRICING_RULE_VIEW",
  "SUBSCRIPTION_BILLING_VIEW",
  "INVOICE_VIEW",
  "PAYMENT_VIEW",
  "DRIVER_EARNINGS_VIEW",
  "RECEIVABLES_VIEW",
  "USER_VIEW",
  "ROLE_VIEW",
  "NOTIFICATION_TEMPLATE_VIEW",
  "COMPLIANCE_VIEW",
  "TENANT_TRANSPORT_COMPLIANCE_VIEW",
  "INCIDENT_VIEW",
  "REPORT_VIEW",
  "PRIVACY_RETENTION_VIEW",
  "COMPANY_SETTINGS_VIEW",
  "AUDIT_LOG_VIEW",
] as const;

const privateScopeRoots: Record<PrivateAppScope, string> = {
  platform: "/platform",
  company: "/company",
  driver: "/portal/driver",
  rider: "/portal/rider",
  organization: "/portal/organization",
};

const publicOnlyRoutes = new Set([
  "/",
  "/login",
  "/forgot-password",
  "/reset-password",
  "/unauthorized",
]);

export const roleLabels: Record<string, string> = {
  ROLE_PLATFORM_ADMIN: "Platform Admin",
  PLATFORM_ADMIN: "Platform Admin",
  SUPER_ADMIN: "Platform Admin",
  ROLE_TENANT_ADMIN: "Company Admin",
  COMPANY_ADMIN: "Company Admin",
  COMPANY_OWNER: "Company Admin",
  ROLE_DISPATCHER: "Dispatcher",
  DISPATCHER: "Dispatcher",
  ROLE_BILLING_ADMIN: "Billing Admin",
  BILLING_ADMIN: "Billing Admin",
  ROLE_COMPLIANCE_ADMIN: "Compliance Admin",
  COMPLIANCE_ADMIN: "Compliance Admin",
  ROLE_DRIVER: "Driver",
  DRIVER: "Driver",
  ROLE_RIDER: "Rider",
  RIDER: "Rider",
  ROLE_GUARDIAN: "Guardian",
  GUARDIAN: "Guardian",
  ROLE_ORGANIZATION_USER: "Organization User",
  ORGANIZATION_USER: "Organization User",
  ROLE_VIEWER: "Viewer",
  VIEWER: "Viewer",
};

function normalizeRole(role: string) {
  return role.trim().toUpperCase();
}

function getCanonicalRole(role: string) {
  const normalizedRole = normalizeRole(role);

  for (const [canonicalRole, aliases] of Object.entries(canonicalRoleAliases)) {
    if (aliases.includes(normalizedRole)) {
      return canonicalRole;
    }
  }

  return normalizedRole.startsWith("ROLE_")
    ? normalizedRole
    : `ROLE_${normalizedRole}`;
}

function getSessionRoles(session: AuthSession | null) {
  return new Set((session?.identity.roles ?? []).map(getCanonicalRole));
}

function hasTenantWorkspace(session: AuthSession | null) {
  return Boolean(session?.identity.tenantId);
}

export function hasRole(session: AuthSession | null, role: string) {
  return getSessionRoles(session).has(getCanonicalRole(role));
}

export function hasAnyRole(session: AuthSession | null, roles: string[]) {
  return roles.some((role) => hasRole(session, role));
}

export function hasPermission(session: AuthSession | null, permission: string) {
  return session?.identity.effectivePermissions.includes(permission) ?? false;
}

export function hasAnyPermission(
  session: AuthSession | null,
  permissions: readonly string[],
) {
  return permissions.some((permission) => hasPermission(session, permission));
}

export function hasAllPermissions(
  session: AuthSession | null,
  permissions: readonly string[],
) {
  return permissions.every((permission) => hasPermission(session, permission));
}

export function isMobileOnlyAccount(session: AuthSession | null) {
  return hasAnyRole(session, ["ROLE_DRIVER", "ROLE_RIDER", "ROLE_GUARDIAN"]);
}

export function isPlatformAdmin(session: AuthSession | null) {
  return session?.identity.tenantId === null && hasRole(session, "ROLE_PLATFORM_ADMIN");
}

export function isCompanyAdmin(session: AuthSession | null) {
  return hasRole(session, "ROLE_TENANT_ADMIN");
}

export function isDispatcher(session: AuthSession | null) {
  return hasRole(session, "ROLE_DISPATCHER");
}

export function isBillingAdmin(session: AuthSession | null) {
  return hasRole(session, "ROLE_BILLING_ADMIN");
}

export function isComplianceAdmin(session: AuthSession | null) {
  return hasRole(session, "ROLE_COMPLIANCE_ADMIN");
}

export function canAccessCompanyWorkspace(session: AuthSession | null) {
  return (
    hasTenantWorkspace(session) &&
    hasAnyPermission(session, COMPANY_WORKSPACE_PERMISSIONS)
  );
}

export function isDriverPortalUser(session: AuthSession | null) {
  return hasTenantWorkspace(session) && hasRole(session, "ROLE_DRIVER") && !isCompanyAdmin(session);
}

export function isRiderPortalUser(session: AuthSession | null) {
  return hasTenantWorkspace(session) && hasRole(session, "ROLE_RIDER");
}

export function isGuardianPortalUser(session: AuthSession | null) {
  return hasTenantWorkspace(session) && hasRole(session, "ROLE_GUARDIAN");
}

export function isOrganizationPortalUser(session: AuthSession | null) {
  return hasTenantWorkspace(session) && hasRole(session, "ROLE_ORGANIZATION_USER");
}

export function getRouteScope(pathname: string): PrivateAppScope | null {
  if (pathname === privateScopeRoots.platform || pathname.startsWith("/platform/")) {
    return "platform";
  }
  if (pathname === privateScopeRoots.company || pathname.startsWith("/company/")) {
    return "company";
  }
  if (pathname === privateScopeRoots.driver || pathname.startsWith("/portal/driver/")) {
    return "driver";
  }
  if (pathname === privateScopeRoots.rider || pathname.startsWith("/portal/rider/")) {
    return "rider";
  }
  if (
    pathname === privateScopeRoots.organization ||
    pathname.startsWith("/portal/organization/")
  ) {
    return "organization";
  }
  return null;
}

export function isPrivateAppPath(pathname: string) {
  return getRouteScope(pathname) !== null;
}

export function canAccessScope(
  session: AuthSession | null,
  scope: PrivateAppScope,
) {
  if (isMobileOnlyAccount(session)) return false;
  switch (scope) {
    case "platform":
      return isPlatformAdmin(session) &&
        hasAnyPermission(session, PLATFORM_WORKSPACE_PERMISSIONS);
    case "company":
      return canAccessCompanyWorkspace(session);
    case "driver":
    case "rider":
      return false;
    case "organization":
      return isOrganizationPortalUser(session) &&
        hasAnyPermission(session, [
          "ORGANIZATION_PORTAL_TRIP_VIEW",
          "ORGANIZATION_PORTAL_PROFILE_UPDATE",
          "ORGANIZATION_PORTAL_CONTRACT_VIEW",
          "ORGANIZATION_PORTAL_INVOICE_VIEW",
          "ORGANIZATION_PORTAL_PAYMENT_VIEW",
        ]);
    default:
      return false;
  }
}

export function getDefaultRoute(session: AuthSession | null) {
  if (isMobileOnlyAccount(session)) return "/unauthorized";
  if (session?.identity.mustChangePassword) return "/account/password";
  if (session?.identity.mfaEnrollmentRequired) return "/account/authenticator";
  if (
    session?.identity.subscriptionRecovery &&
    hasAllPermissions(session, [
      "SUBSCRIPTION_BILLING_VIEW",
      "SUBSCRIPTION_BILLING_INVOICE_VIEW",
    ])
  ) {
    return "/company/subscription-billing";
  }
  if (isPlatformAdmin(session)) {
    const platformRoutes: ReadonlyArray<readonly [string, string]> = [
      ["PLATFORM_DASHBOARD_VIEW", "/platform"],
      ["PLATFORM_TENANT_VIEW", "/platform/tenants"],
      ["COMPANY_APPLICATION_VIEW", "/platform/company-applications"],
      ["PLATFORM_USER_VIEW", "/platform/users"],
      ["ROLE_VIEW", "/platform/roles"],
      ["SUBSCRIPTION_PLAN_VIEW", "/platform/subscription-plans"],
      ["PRIVACY_RETENTION_VIEW", "/platform/privacy-retention"],
      ["PLATFORM_LEGAL_DOCUMENT_VIEW", "/platform/legal-documents"],
      ["SUBSCRIPTION_BILLING_VIEW", "/platform/subscription-billing"],
      ["TENANT_SUBSCRIPTION_VIEW", "/platform/tenant-subscriptions"],
      ["FEATURE_FLAG_VIEW", "/platform/feature-flags"],
      ["AUDIT_LOG_VIEW", "/platform/audit-logs"],
    ];
    return platformRoutes.find(([permission]) => hasPermission(session, permission))?.[1]
      ?? "/unauthorized";
  }
  if (isOrganizationPortalUser(session) && canAccessScope(session, "organization")) {
    return "/portal/organization";
  }
  const companyRoutes: ReadonlyArray<readonly [string, string]> = [
    ["DASHBOARD_VIEW", "/company"],
    ["DISPATCH_BOARD_VIEW", "/company/dispatch"],
    ["RIDE_VIEW", "/company/rides"],
    ["INVOICE_VIEW", "/company/invoices"],
    ["DRIVER_VIEW", "/company/drivers"],
    ["COMPLIANCE_VIEW", "/company/compliance"],
    ["REPORT_VIEW", "/company/reports"],
    ["USER_VIEW", "/company/users"],
    ["ROLE_VIEW", "/company/roles"],
    ["COMPANY_SETTINGS_VIEW", "/company/settings"],
    ["SUBSCRIPTION_BILLING_VIEW", "/company/subscription-billing"],
    ["PRIVACY_RETENTION_VIEW", "/company/privacy-retention"],
    ["AUDIT_LOG_VIEW", "/company/audit-logs"],
  ];
  const companyRoute = companyRoutes.find(([permission]) =>
    hasPermission(session, permission),
  )?.[1];
  if (companyRoute) return companyRoute;
  return session ? "/unauthorized" : "/login";
}

export function resolvePostLoginRoute(
  session: AuthSession | null,
  requestedPath?: string | null,
) {
  if (!requestedPath || publicOnlyRoutes.has(requestedPath)) {
    return getDefaultRoute(session);
  }

  const requestedScope = getRouteScope(requestedPath);
  if (!requestedScope) {
    return getDefaultRoute(session);
  }

  return canAccessScope(session, requestedScope)
    ? requestedPath
    : getDefaultRoute(session);
}

export function resolveAccessFailureRedirect(
  session: AuthSession | null,
  attemptedPath: string,
) {
  const fallbackRoute = getDefaultRoute(session);
  const attemptedScope = getRouteScope(attemptedPath);
  const fallbackScope = getRouteScope(fallbackRoute);

  if (
    fallbackRoute !== "/login" &&
    attemptedScope &&
    fallbackScope &&
    attemptedScope !== fallbackScope
  ) {
    return fallbackRoute;
  }

  return null;
}

export function getRoleLabel(role: string) {
  const canonicalRole = getCanonicalRole(role);
  return (
    roleLabels[canonicalRole] ??
    canonicalRole.replace(/^ROLE_/, "").replaceAll("_", " ")
  );
}
