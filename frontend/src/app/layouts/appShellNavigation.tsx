import type { ReactNode } from "react";
import ApartmentRoundedIcon from "@mui/icons-material/ApartmentRounded";
import AssessmentRoundedIcon from "@mui/icons-material/AssessmentRounded";
import AssignmentTurnedInRoundedIcon from "@mui/icons-material/AssignmentTurnedInRounded";
import AttachMoneyRoundedIcon from "@mui/icons-material/AttachMoneyRounded";
import AutoAwesomeMotionRoundedIcon from "@mui/icons-material/AutoAwesomeMotionRounded";
import BadgeRoundedIcon from "@mui/icons-material/BadgeRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import ContactPhoneRoundedIcon from "@mui/icons-material/ContactPhoneRounded";
import DashboardRoundedIcon from "@mui/icons-material/DashboardRounded";
import DirectionsCarFilledRoundedIcon from "@mui/icons-material/DirectionsCarFilledRounded";
import DriveEtaRoundedIcon from "@mui/icons-material/DriveEtaRounded";
import FactCheckRoundedIcon from "@mui/icons-material/FactCheckRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import NotificationsRoundedIcon from "@mui/icons-material/NotificationsRounded";
import PaymentsRoundedIcon from "@mui/icons-material/PaymentsRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import ReportProblemRoundedIcon from "@mui/icons-material/ReportProblemRounded";
import RouteRoundedIcon from "@mui/icons-material/RouteRounded";
import SecurityRoundedIcon from "@mui/icons-material/SecurityRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import AccessibleRoundedIcon from "@mui/icons-material/AccessibleRounded";
import RepeatRoundedIcon from "@mui/icons-material/RepeatRounded";
import type { AuthSession } from "../../features/auth/types";
import type { RuntimeModuleAccess } from "../../features/runtime/api/runtimeApi";
import {
  hasAnyPermission,
  hasAllPermissions,
  hasPermission,
  canAccessCompanyWorkspace,
  getDefaultRoute,
  isMobileOnlyAccount,
  isDriverPortalUser,
  isGuardianPortalUser,
  isOrganizationPortalUser,
  isPlatformAdmin,
  isRiderPortalUser,
} from "../../features/auth/access";

type AppShellScope =
  | "platform"
  | "company"
  | "driver"
  | "rider"
  | "organization";
export interface AppShellNavItem {
  label: string;
  description: string;
  to: string;
  icon: ReactNode;
  requiredModule?: keyof RuntimeModuleAccess;
  requiredPermission?: string;
  requiredAnyPermissions?: string[];
  requiredAllPermissions?: string[];
}

export interface AppShellNavSection {
  title: string;
  items: AppShellNavItem[];
}

export interface AppShellView {
  scope: AppShellScope;
  scopeLabel: string;
  title: string;
  description: string;
  sections: AppShellNavSection[];
}

const platformSections: AppShellNavSection[] = [
  {
    title: "Platform",
    items: [
      {
        label: "Dashboard",
        description: "Portfolio health, onboarding, and company activity.",
        to: "/platform",
        icon: <DashboardRoundedIcon fontSize="small" />,
        requiredPermission: "PLATFORM_DASHBOARD_VIEW",
      },
      {
        label: "Tenants",
        description: "Provisioned customer organizations and workspace state.",
        to: "/platform/tenants",
        icon: <ApartmentRoundedIcon fontSize="small" />,
        requiredPermission: "PLATFORM_TENANT_VIEW",
      },
      {
        label: "Company Applications",
        description: "Public intake queue and onboarding review workflow.",
        to: "/platform/company-applications",
        icon: <AssignmentTurnedInRoundedIcon fontSize="small" />,
        requiredPermission: "COMPANY_APPLICATION_VIEW",
      },
      {
        label: "Users",
        description: "Cross-tenant user administration and account posture.",
        to: "/platform/users",
        icon: <BadgeRoundedIcon fontSize="small" />,
        requiredPermission: "PLATFORM_USER_VIEW",
      },
      {
        label: "Roles",
        description: "Governed access model and assignment visibility.",
        to: "/platform/roles",
        icon: <SecurityRoundedIcon fontSize="small" />,
        requiredPermission: "ROLE_VIEW",
      },
    ],
  },
  {
    title: "SaaS administration",
    items: [
      {
        label: "Subscription Plans",
        description: "Commercial packaging, limits, and entitlement bundles.",
        to: "/platform/subscription-plans",
        icon: <AttachMoneyRoundedIcon fontSize="small" />,
        requiredPermission: "SUBSCRIPTION_PLAN_VIEW",
      },
      { label: "Privacy & Retention", description: "Privacy retention defaults, company overrides and legal holds.", to: "/platform/privacy-retention", icon: <SecurityRoundedIcon fontSize="small" />, requiredPermission: "PRIVACY_RETENTION_VIEW" },
      { label: "Legal Documents", description: "Edit and publish the platform Privacy Policy and Terms of Use.", to: "/platform/legal-documents", icon: <SecurityRoundedIcon fontSize="small" />, requiredPermission: "PLATFORM_LEGAL_DOCUMENT_VIEW" },
      { label: "Subscription Billing", description: "Per-driver platform subscriptions, renewal invoices and receipts.", to: "/platform/subscription-billing", icon: <ReceiptLongRoundedIcon fontSize="small" />, requiredAllPermissions: ["SUBSCRIPTION_BILLING_VIEW", "SUBSCRIPTION_BILLING_INVOICE_VIEW"] },
      {
        label: "Tenant Subscriptions",
        description: "Assignments, trials, renewals, and lifecycle controls.",
        to: "/platform/tenant-subscriptions",
        icon: <ReceiptLongRoundedIcon fontSize="small" />,
        requiredPermission: "TENANT_SUBSCRIPTION_VIEW",
      },
      {
        label: "Feature Flags",
        description: "Rollouts, entitlements, and tenant-specific overrides.",
        to: "/platform/feature-flags",
        icon: <AutoAwesomeMotionRoundedIcon fontSize="small" />,
        requiredPermission: "FEATURE_FLAG_VIEW",
      },
      {
        label: "Audit Logs",
        description: "Platform-wide administrative activity and review trail.",
        to: "/platform/audit-logs",
        icon: <HistoryRoundedIcon fontSize="small" />,
        requiredPermission: "AUDIT_LOG_VIEW",
      },
    ],
  },
];

const companySections: AppShellNavSection[] = [
  {
    title: "Overview",
    items: [
      {
        label: "Dashboard",
        description: "Company-level operational posture and admin coverage.",
        to: "/company",
        icon: <DashboardRoundedIcon fontSize="small" />,
        requiredPermission: "DASHBOARD_VIEW",
      },
      {
        label: "Notifications",
        description:
          "Operational, billing, and workflow alerts for the current user.",
        to: "/company/notifications",
        icon: <NotificationsRoundedIcon fontSize="small" />,
        requiredModule: "notifications",
        requiredPermission: "NOTIFICATION_VIEW",
      },
    ],
  },
  {
    title: "Operations",
    items: [
      {
        label: "Riders",
        description:
          "Rider onboarding, support needs, and active service records.",
        to: "/company/riders",
        icon: <AccessibleRoundedIcon fontSize="small" />,
        requiredPermission: "RIDER_VIEW",
      },
      {
        label: "Guardians",
        description:
          "Family contacts, pickup authorization, and billing visibility.",
        to: "/company/guardians",
        icon: <ContactPhoneRoundedIcon fontSize="small" />,
        requiredPermission: "GUARDIAN_VIEW",
      },
      {
        label: "Drivers",
        description: "Driver onboarding, readiness, and assignment posture.",
        to: "/company/drivers",
        icon: <DriveEtaRoundedIcon fontSize="small" />,
        requiredPermission: "DRIVER_VIEW",
      },
      {
        label: "Vehicles",
        description:
          "Fleet readiness, lifecycle control, and compliance status.",
        to: "/company/vehicles",
        icon: <DirectionsCarFilledRoundedIcon fontSize="small" />,
        requiredPermission: "VEHICLE_VIEW",
      },
      {
        label: "Rides",
        description:
          "One-off ride intake, lifecycle control, and scheduling readiness.",
        to: "/company/rides",
        icon: <CalendarMonthRoundedIcon fontSize="small" />,
        requiredModule: "dispatch",
        requiredPermission: "RIDE_VIEW",
      },
      {
        label: "Recurring Rides",
        description:
          "Recurring service templates and controlled ride generation.",
        to: "/company/recurring-rides",
        icon: <RepeatRoundedIcon fontSize="small" />,
        requiredModule: "recurringRides",
        requiredPermission: "RECURRING_RIDE_VIEW",
      },
      {
        label: "Dispatch",
        description:
          "Assignment coverage, exception handling, and day-of-service control.",
        to: "/company/dispatch",
        icon: <DirectionsCarFilledRoundedIcon fontSize="small" />,
        requiredModule: "dispatch",
        requiredPermission: "DISPATCH_BOARD_VIEW",
      },
      {
        label: "Routes",
        description: "Route manifests, sequencing, and operational readiness.",
        to: "/company/routes",
        icon: <RouteRoundedIcon fontSize="small" />,
        requiredModule: "routes",
        requiredPermission: "ROUTE_VIEW",
      },
    ],
  },
  {
    title: "Partners",
    items: [
      { label: "Organizations", description: "Partner records and service relationships.", to: "/company/organizations", icon: <ApartmentRoundedIcon fontSize="small" />, requiredPermission: "ORGANIZATION_VIEW" },
      { label: "Contracts", description: "Partner agreements and billing terms.", to: "/company/contracts", icon: <AssignmentTurnedInRoundedIcon fontSize="small" />, requiredPermission: "CONTRACT_VIEW" },
      { label: "Service Areas", description: "Communities and service coverage.", to: "/company/service-areas", icon: <RouteRoundedIcon fontSize="small" />, requiredPermission: "SERVICE_AREA_VIEW" },
    ],
  },
  {
    title: "Finance",
    items: [
      {
        label: "Pricing Rules",
        description:
          "Rate policies, bill-to models, and service pricing controls.",
        to: "/company/pricing-rules",
        icon: <AttachMoneyRoundedIcon fontSize="small" />,
        requiredModule: "billing",
        requiredPermission: "PRICING_RULE_VIEW",
      },
      { label: "Platform Subscription", description: "Bakaroo platform subscription invoices and payment history.", to: "/company/subscription-billing", icon: <ReceiptLongRoundedIcon fontSize="small" />, requiredAllPermissions: ["SUBSCRIPTION_BILLING_VIEW", "SUBSCRIPTION_BILLING_INVOICE_VIEW"] },
      {
        label: "Invoices",
        description: "Drafts, issuance, balances, and billing workflow status.",
        to: "/company/invoices",
        icon: <ReceiptLongRoundedIcon fontSize="small" />,
        requiredModule: "billing",
        requiredPermission: "INVOICE_VIEW",
      },
      {
        label: "Payments",
        description: "Manual payment recording, application, and tracing.",
        to: "/company/payments",
        icon: <PaymentsRoundedIcon fontSize="small" />,
        requiredModule: "billing",
        requiredPermission: "PAYMENT_VIEW",
      },
      {
        label: "Driver earnings",
        description: "Driver payment ledger, earning rate, and adjustments.",
        to: "/company/driver-earnings",
        icon: <PaymentsRoundedIcon fontSize="small" />,
        requiredModule: "billing",
        requiredPermission: "DRIVER_EARNINGS_VIEW",
      },
      {
        label: "Receivables",
        description: "Aging exposure, overdue balances, and follow-up posture.",
        to: "/company/receivables",
        icon: <AttachMoneyRoundedIcon fontSize="small" />,
        requiredModule: "billing",
        requiredPermission: "RECEIVABLES_VIEW",
      },
    ],
  },
  {
    title: "Governance",
    items: [
      {
        label: "Users",
        description: "Manage company administrators and operational users.",
        to: "/company/users",
        icon: <BadgeRoundedIcon fontSize="small" />,
        requiredPermission: "USER_VIEW",
      },
      {
        label: "Roles",
        description: "Tenant-safe role definitions and usage visibility.",
        to: "/company/roles",
        icon: <SecurityRoundedIcon fontSize="small" />,
        requiredPermission: "ROLE_VIEW",
      },
      {
        label: "Notification Templates",
        description: "Tenant-managed rendering for in-app and email hooks.",
        to: "/company/notification-templates",
        icon: <AutoAwesomeMotionRoundedIcon fontSize="small" />,
        requiredModule: "notifications",
        requiredPermission: "NOTIFICATION_TEMPLATE_VIEW",
      },
      {
        label: "Compliance",
        description:
          "Issue tracking for expiring, missing, and rejected documents.",
        to: "/company/compliance",
        icon: <FactCheckRoundedIcon fontSize="small" />,
        requiredModule: "compliance",
        requiredPermission: "COMPLIANCE_VIEW",
      },
      {
        label: "Transport Compliance",
        description: "Operator authority, insurance, safeguarding, privacy, and accessibility attestation.",
        to: "/company/transport-compliance",
        icon: <FactCheckRoundedIcon fontSize="small" />,
        requiredModule: "compliance",
        requiredPermission: "TENANT_TRANSPORT_COMPLIANCE_VIEW",
      },
      {
        label: "Incidents",
        description: "Complaint, safety, and operational issue workflow.",
        to: "/company/incidents",
        icon: <ReportProblemRoundedIcon fontSize="small" />,
        requiredModule: "incidents",
        requiredPermission: "INCIDENT_VIEW",
      },
      {
        label: "Reports",
        description:
          "Operational, billing, compliance, and incident reporting.",
        to: "/company/reports",
        icon: <AssessmentRoundedIcon fontSize="small" />,
        requiredModule: "reports",
        requiredPermission: "REPORT_VIEW",
      },
      { label: "Privacy & Retention", description: "Privacy retention defaults, company overrides and legal holds.", to: "/company/privacy-retention", icon: <SecurityRoundedIcon fontSize="small" />, requiredPermission: "PRIVACY_RETENTION_VIEW" },
      {
        label: "Settings",
        description:
          "Tenant profile, defaults, policies, and branding controls.",
        to: "/company/settings",
        icon: <SettingsRoundedIcon fontSize="small" />,
        requiredPermission: "COMPANY_SETTINGS_VIEW",
      },
      {
        label: "Audit Logs",
        description:
          "Tenant administrative activity and governance review trail.",
        to: "/company/audit-logs",
        icon: <HistoryRoundedIcon fontSize="small" />,
        requiredPermission: "AUDIT_LOG_VIEW",
      },
    ],
  },
];

const driverSections: AppShellNavSection[] = [
  {
    title: "Driver Portal",
    items: [
      {
        label: "Dashboard",
        description: "Today’s rides, route readiness, and personal alerts.",
        to: "/portal/driver",
        icon: <DashboardRoundedIcon fontSize="small" />,
        requiredPermission: "DRIVER_PORTAL_ASSIGNMENT_VIEW",
      },
      {
        label: "Profile",
        description: "Self-service contact, address, and emergency details.",
        to: "/portal/driver/profile",
        icon: <BadgeRoundedIcon fontSize="small" />,
        requiredPermission: "DRIVER_PORTAL_PROFILE_UPDATE",
      },
      {
        label: "Compliance",
        description: "Document status, expirations, and compliance issues.",
        to: "/portal/driver/compliance",
        icon: <FactCheckRoundedIcon fontSize="small" />,
        requiredPermission: "DRIVER_PORTAL_COMPLIANCE_VIEW",
      },
      {
        label: "Rides",
        description: "Assigned trip queue, ride detail, and status updates.",
        to: "/portal/driver/rides",
        icon: <CalendarMonthRoundedIcon fontSize="small" />,
        requiredPermission: "DRIVER_PORTAL_ASSIGNMENT_VIEW",
      },
      {
        label: "Routes",
        description: "Daily manifests, stops, and route context.",
        to: "/portal/driver/routes",
        icon: <RouteRoundedIcon fontSize="small" />,
        requiredPermission: "DRIVER_PORTAL_ASSIGNMENT_VIEW",
      },
      {
        label: "Notifications",
        description: "Operational alerts and account messages.",
        to: "/portal/driver/notifications",
        icon: <NotificationsRoundedIcon fontSize="small" />,
        requiredPermission: "NOTIFICATION_VIEW",
      },
    ],
  },
];

const riderSections: AppShellNavSection[] = [
  {
    title: "Rider And Guardian Portal",
    items: [
      {
        label: "Dashboard",
        description: "Account overview, linked riders, and ride snapshot.",
        to: "/portal/rider",
        icon: <DashboardRoundedIcon fontSize="small" />,
        requiredAnyPermissions: ["RIDER_PORTAL_TRIP_VIEW", "GUARDIAN_PORTAL_TRIP_VIEW"],
      },
      {
        label: "Profile",
        description: "Contact details, addresses, and preferences.",
        to: "/portal/rider/profile",
        icon: <BadgeRoundedIcon fontSize="small" />,
        requiredAnyPermissions: ["RIDER_PORTAL_PROFILE_UPDATE", "GUARDIAN_PORTAL_PROFILE_UPDATE"],
      },
      {
        label: "Rides",
        description: "Visible trips, ride timing, and service status.",
        to: "/portal/rider/rides",
        icon: <CalendarMonthRoundedIcon fontSize="small" />,
        requiredAnyPermissions: ["RIDER_PORTAL_TRIP_VIEW", "GUARDIAN_PORTAL_TRIP_VIEW"],
      },
      {
        label: "Billing",
        description: "Invoices, balances, and payment history.",
        to: "/portal/rider/billing",
        icon: <AttachMoneyRoundedIcon fontSize="small" />,
        requiredAnyPermissions: ["RIDER_PORTAL_BILLING_VIEW", "GUARDIAN_PORTAL_BILLING_VIEW"],
      },
      {
        label: "Notifications",
        description: "Portal alerts and communication updates.",
        to: "/portal/rider/notifications",
        icon: <NotificationsRoundedIcon fontSize="small" />,
        requiredPermission: "NOTIFICATION_VIEW",
      },
    ],
  },
];

const organizationSections: AppShellNavSection[] = [
  {
    title: "Organization Portal",
    items: [
      {
        label: "Dashboard",
        description:
          "Organization overview, service snapshot, and billing summary.",
        to: "/portal/organization",
        icon: <DashboardRoundedIcon fontSize="small" />,
        requiredAnyPermissions: ["ORGANIZATION_PORTAL_TRIP_VIEW", "ORGANIZATION_PORTAL_INVOICE_VIEW"],
      },
      {
        label: "Profile",
        description: "Current organization contact details.",
        to: "/portal/organization/profile",
        icon: <BadgeRoundedIcon fontSize="small" />,
        requiredPermission: "ORGANIZATION_PORTAL_PROFILE_UPDATE",
      },
      {
        label: "Roster",
        description: "Organization contacts and linked riders.",
        to: "/portal/organization/roster",
        icon: <ContactPhoneRoundedIcon fontSize="small" />,
        requiredPermission: "ORGANIZATION_PORTAL_TRIP_VIEW",
      },
      {
        label: "Contracts",
        description: "Agreements and visible ride activity.",
        to: "/portal/organization/contracts",
        icon: <ReceiptLongRoundedIcon fontSize="small" />,
        requiredPermission: "ORGANIZATION_PORTAL_CONTRACT_VIEW",
      },
      {
        label: "Billing",
        description: "Invoices, balances, and payment history.",
        to: "/portal/organization/billing",
        icon: <AttachMoneyRoundedIcon fontSize="small" />,
        requiredAnyPermissions: ["ORGANIZATION_PORTAL_INVOICE_VIEW", "ORGANIZATION_PORTAL_PAYMENT_VIEW"],
      },
      {
        label: "Notifications",
        description: "Portal alerts and account updates.",
        to: "/portal/organization/notifications",
        icon: <NotificationsRoundedIcon fontSize="small" />,
        requiredPermission: "NOTIFICATION_VIEW",
      },
    ],
  },
];

function hasNavPermission(item: AppShellNavItem, session: AuthSession | null) {
  if (item.requiredPermission && !hasPermission(session, item.requiredPermission)) {
    return false;
  }
  if (
    item.requiredAnyPermissions &&
    !hasAnyPermission(session, item.requiredAnyPermissions)
  ) {
    return false;
  }
  if (
    item.requiredAllPermissions &&
    !hasAllPermissions(session, item.requiredAllPermissions)
  ) {
    return false;
  }
  return Boolean(
    item.requiredPermission ||
    item.requiredAnyPermissions ||
    item.requiredAllPermissions,
  );
}

function filterSections(
  sections: AppShellNavSection[],
  session: AuthSession | null,
  moduleAccess: RuntimeModuleAccess | null,
) {
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        const moduleEnabled = item.requiredModule
          ? moduleAccess !== null && moduleAccess[item.requiredModule] === true
          : true;
        return moduleEnabled && hasNavPermission(item, session);
      }),
    }))
    .filter((section) => section.items.length > 0);
}

function flattenSections(sections: AppShellNavSection[]) {
  return sections.flatMap((section) => section.items);
}

function isRootDashboardPath(pathname: string) {
  return (
    pathname === "/platform" ||
    pathname === "/company" ||
    pathname === "/portal/driver" ||
    pathname === "/portal/rider" ||
    pathname === "/portal/organization"
  );
}

function doesNavItemMatchPath(item: AppShellNavItem, pathname: string) {
  if (isRootDashboardPath(item.to)) {
    return pathname === item.to;
  }

  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export function findAppShellNavItemForPath(
  pathname: string,
  sections: AppShellNavSection[],
) {
  return (
    [...flattenSections(sections)]
      .sort((left, right) => right.to.length - left.to.length)
      .find((item) => doesNavItemMatchPath(item, pathname)) ?? null
  );
}

export function canAccessShellPath(
  session: AuthSession | null,
  moduleAccess: RuntimeModuleAccess | null,
  pathname: string,
) {
  const shellView = buildAppShellView(session, moduleAccess);
  const profilePath = getAppShellProfilePath(session, moduleAccess);

  return (
    findAppShellNavItemForPath(pathname, shellView.sections) !== null ||
    (profilePath !== null && doesNavItemMatchPath({ to: profilePath } as AppShellNavItem, pathname))
  );
}

export function getAppShellHomePath(
  session: AuthSession | null,
  moduleAccess: RuntimeModuleAccess | null,
) {
  const shellView = buildAppShellView(session, moduleAccess);
  return flattenSections(shellView.sections)[0]?.to ?? getDefaultRoute(session);
}

export function getAppShellProfilePath(
  session: AuthSession | null,
  moduleAccess: RuntimeModuleAccess | null,
) {
  if (isMobileOnlyAccount(session)) return null;
  if (isPlatformAdmin(session)) {
    return "/platform/profile";
  }

  if (canAccessCompanyWorkspace(session)) {
    return "/company/security";
  }

  const shellView = buildAppShellView(session, moduleAccess);
  const items = flattenSections(shellView.sections);

  return (
    items.find((item) => item.label === "Profile")?.to ??
    items.find((item) => item.to === "/company/settings")?.to ??
    null
  );
}

export function buildAppShellView(
  session: AuthSession | null,
  moduleAccess: RuntimeModuleAccess | null,
): AppShellView {
  if (isMobileOnlyAccount(session)) {
    return {
      scope: "company",
      scopeLabel: "Mobile only",
      title: "Use the Bakaroo Transport mobile app",
      description: "Rider, driver and guardian accounts have no web workspace.",
      sections: [],
    };
  }
  if (isPlatformAdmin(session)) {
    return {
      scope: "platform",
      scopeLabel: "Platform",
      title: "Operations control plane",
      description:
        "Tenant onboarding, SaaS administration, identity governance, and audit visibility across the platform.",
      sections: filterSections(platformSections, session, null),
    };
  }

  if (isDriverPortalUser(session)) {
    return {
      scope: "driver",
      scopeLabel: "Driver Portal",
      title: "Driver workspace",
      description:
        "Assigned rides, route readiness, compliance visibility, and notifications in one focused portal shell.",
      sections: driverSections,
    };
  }

  if (isRiderPortalUser(session) || isGuardianPortalUser(session)) {
    return {
      scope: "rider",
      scopeLabel: "Rider Portal",
      title: "Rider and guardian workspace",
      description:
        "Ride visibility, billing, and communication updates in a focused self-service portal.",
      sections: riderSections,
    };
  }

  if (isOrganizationPortalUser(session)) {
    return {
      scope: "organization",
      scopeLabel: "Organization Portal",
      title: "Organization workspace",
      description:
        "Roster, contract, billing, and communication visibility for organization contacts.",
      sections: organizationSections,
    };
  }

  const dispatcher = hasPermission(session, "DISPATCH_BOARD_VIEW");
  const billingAdmin = hasAnyPermission(session, [
    "INVOICE_VIEW",
    "PAYMENT_VIEW",
    "RECEIVABLES_VIEW",
  ]);
  const complianceAdmin = hasPermission(session, "COMPLIANCE_VIEW");

  return {
    scope: "company",
    scopeLabel: "Company",
    title: dispatcher
        ? "Dispatch workspace"
        : billingAdmin
          ? "Billing workspace"
          : complianceAdmin
            ? "Compliance workspace"
            : "Company workspace",
    description: dispatcher
        ? "Scheduling, rides, dispatch, route execution, and operational coordination for company teams."
        : billingAdmin
          ? "Pricing, invoices, payments, receivables, and financial reporting for the current tenant."
          : complianceAdmin
            ? "Driver, vehicle, compliance, incident, and governance visibility for the current tenant."
            : "Tenant-scoped workspace for company operations.",
    sections: filterSections(companySections, session, moduleAccess),
  };
}
