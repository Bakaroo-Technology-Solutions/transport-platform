import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { dashboardMetricGroup } from "../components/dashboardMetricGroups";
import { OnboardingChecklist } from "../components/OnboardingChecklist";
import { useEffect, useState, type ReactNode } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Skeleton,
  Stack,
  Typography,
} from "@mui/material";
import ApartmentRoundedIcon from "@mui/icons-material/ApartmentRounded";
import AccessibleRoundedIcon from "@mui/icons-material/AccessibleRounded";
import AssignmentTurnedInRoundedIcon from "@mui/icons-material/AssignmentTurnedInRounded";
import AttachMoneyRoundedIcon from "@mui/icons-material/AttachMoneyRounded";
import BadgeRoundedIcon from "@mui/icons-material/BadgeRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import ContactPhoneRoundedIcon from "@mui/icons-material/ContactPhoneRounded";
import DirectionsCarFilledRoundedIcon from "@mui/icons-material/DirectionsCarFilledRounded";
import BuildCircleRoundedIcon from "@mui/icons-material/BuildCircleRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DescriptionRoundedIcon from "@mui/icons-material/DescriptionRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import PersonAddAltRoundedIcon from "@mui/icons-material/PersonAddAltRounded";
import RepeatRoundedIcon from "@mui/icons-material/RepeatRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import ReportProblemRoundedIcon from "@mui/icons-material/ReportProblemRounded";
import RouteRoundedIcon from "@mui/icons-material/RouteRounded";
import SecurityRoundedIcon from "@mui/icons-material/SecurityRounded";
import ShieldRoundedIcon from "@mui/icons-material/ShieldRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { Link as RouterLink } from "react-router-dom";
import { isPlatformAdmin } from "../../auth/access";
import { useAuth } from "../../auth/context/AuthContext";
import { MetricCard } from "../../../shared/components/MetricCard";
import { PageCard } from "../../../shared/components/PageCard";
import { PageHero } from "../../../shared/components/PageHero";
import { OperationsPulse } from "../../../shared/components/OperationsPulse";
import { RecentActivityList } from "../../../shared/components/RecentActivityList";
import {
  dashboardApi,
  type CompanyDashboardSummary,
  type PlatformDashboardSummary,
} from "../api/dashboardApi";

type SummaryCard = {
  key: string;
  label: string;
  icon: ReactNode;
  caption: string;
};

export function DashboardPage() {
  const { session, hasPermission, hasAnyPermission } = useAuth();
  const platformAdmin = isPlatformAdmin(session);
  const canViewDashboard = hasPermission(
    platformAdmin ? "PLATFORM_DASHBOARD_VIEW" : "DASHBOARD_VIEW",
  );
  const [platformSummary, setPlatformSummary] =
    useState<PlatformDashboardSummary | null>(null);
  const [companySummary, setCompanySummary] =
    useState<CompanyDashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const platformCards: SummaryCard[] = [
    {
      key: "totalTenants",
      label: "Total Tenants",
      icon: <GroupsRoundedIcon color="primary" />,
      caption: "Provisioned companies across the platform.",
    },
    {
      key: "activeTenants",
      label: "Active Tenants",
      icon: <ApartmentRoundedIcon color="primary" />,
      caption: "Operational companies with live access.",
    },
    {
      key: "suspendedTenants",
      label: "Suspended Tenants",
      icon: <CloseRoundedIcon color="primary" />,
      caption: "Companies paused from operational access.",
    },
    {
      key: "activeSubscriptions",
      label: "Active Subscriptions",
      icon: <AttachMoneyRoundedIcon color="primary" />,
      caption: "Tenants currently running on active commercial subscriptions.",
    },
    {
      key: "trialSubscriptions",
      label: "Trial Subscriptions",
      icon: <AssignmentTurnedInRoundedIcon color="primary" />,
      caption: "Tenants in trial mode and approaching commercial conversion.",
    },
    {
      key: "activeSubscriptionPlans",
      label: "Active Plans",
      icon: <ReceiptLongRoundedIcon color="primary" />,
      caption:
        "Commercial plan definitions currently available for assignment.",
    },
    {
      key: "activeFeatureFlags",
      label: "Active Feature Flags",
      icon: <SecurityRoundedIcon color="primary" />,
      caption:
        "Runtime entitlements and staged rollout controls currently enabled.",
    },
    {
      key: "pendingApplications",
      label: "Pending Applications",
      icon: <AssignmentTurnedInRoundedIcon color="primary" />,
      caption: "Inbound companies awaiting review decisions.",
    },
    {
      key: "pendingUsers",
      label: "Pending Users",
      icon: <PersonAddAltRoundedIcon color="primary" />,
      caption: "User accounts still awaiting activation.",
    },
    {
      key: "activeUsers",
      label: "Active Users",
      icon: <CheckCircleRoundedIcon color="primary" />,
      caption: "Currently enabled platform and tenant users.",
    },
  ];

  const companyCards: SummaryCard[] = [
    {
      key: "totalUsers",
      label: "Total Users",
      icon: <GroupsRoundedIcon color="primary" />,
      caption: "All accounts assigned to your tenant.",
    },
    {
      key: "activeUsers",
      label: "Active Users",
      icon: <CheckCircleRoundedIcon color="primary" />,
      caption: "Accounts that can sign in and operate now.",
    },
    {
      key: "pendingUsers",
      label: "Pending Users",
      icon: <PersonAddAltRoundedIcon color="primary" />,
      caption: "Invited accounts awaiting activation.",
    },
    {
      key: "suspendedUsers",
      label: "Suspended Users",
      icon: <CloseRoundedIcon color="primary" />,
      caption: "Accounts blocked until reactivated.",
    },
    {
      key: "unreadNotifications",
      label: "Unread Notifications",
      icon: <WarningAmberRoundedIcon color="primary" />,
      caption:
        "Current-user alerts still waiting for review in the notification center.",
    },
    {
      key: "openComplianceIssues",
      label: "Open Compliance Issues",
      icon: <ShieldRoundedIcon color="primary" />,
      caption:
        "Active driver and vehicle issues that still require an operator action or updated documents.",
    },
    {
      key: "criticalComplianceIssues",
      label: "Critical Compliance Issues",
      icon: <WarningAmberRoundedIcon color="primary" />,
      caption:
        "Highest-severity issues that threaten assignment readiness across the tenant fleet.",
    },
    {
      key: "documentsExpiringSoon",
      label: "Documents Expiring Soon",
      icon: <DescriptionRoundedIcon color="primary" />,
      caption:
        "Documents approaching expiry inside the configured early-warning window.",
    },
    {
      key: "openIncidents",
      label: "Open Incidents",
      icon: <ReportProblemRoundedIcon color="primary" />,
      caption:
        "Operational complaints, safety events, and escalations still moving through the incident workflow.",
    },
    {
      key: "criticalIncidents",
      label: "Critical Incidents",
      icon: <WarningAmberRoundedIcon color="primary" />,
      caption:
        "Critical-severity incident volume requiring immediate tenant follow-up.",
    },
    {
      key: "resolvedIncidents",
      label: "Resolved Incidents",
      icon: <CheckCircleRoundedIcon color="primary" />,
      caption:
        "Incidents with documented resolution that may still need close-out review.",
    },
    {
      key: "availableReportsCount",
      label: "Available Reports",
      icon: <ReceiptLongRoundedIcon color="primary" />,
      caption:
        "Predefined operational and financial reports available inside the company workspace.",
    },
    {
      key: "settingsProfileCompletenessPercent",
      label: "Settings Completeness",
      icon: <SettingsRoundedIcon color="primary" />,
      caption:
        "Profile and operational configuration completeness for the current tenant.",
    },
    {
      key: "totalRiders",
      label: "Total Riders",
      icon: <AccessibleRoundedIcon color="primary" />,
      caption: "Rider records currently managed by your tenant.",
    },
    {
      key: "activeRiders",
      label: "Active Riders",
      icon: <CheckCircleRoundedIcon color="primary" />,
      caption:
        "Riders currently ready for future scheduling and dispatch workflows.",
    },
    {
      key: "waitlistedRiders",
      label: "Waitlisted Riders",
      icon: <AssignmentTurnedInRoundedIcon color="primary" />,
      caption: "Riders intentionally held in a waitlisted onboarding state.",
    },
    {
      key: "ridersRequiringWheelchairSupport",
      label: "Wheelchair Support Riders",
      icon: <AccessibleRoundedIcon color="primary" />,
      caption: "Riders flagged for wheelchair support readiness.",
    },
    {
      key: "ridersRequiringEscort",
      label: "Escort Support Riders",
      icon: <ContactPhoneRoundedIcon color="primary" />,
      caption: "Riders who require an escort for future operations.",
    },
    {
      key: "totalDrivers",
      label: "Total Drivers",
      icon: <BadgeRoundedIcon color="primary" />,
      caption: "Driver records currently managed by your tenant.",
    },
    {
      key: "activeDrivers",
      label: "Active Drivers",
      icon: <CheckCircleRoundedIcon color="primary" />,
      caption: "Drivers currently ready for future operational assignment.",
    },
    {
      key: "driversPendingReview",
      label: "Drivers Pending Review",
      icon: <AssignmentTurnedInRoundedIcon color="primary" />,
      caption: "Drivers still moving through onboarding review.",
    },
    {
      key: "driversWithExpiredDocuments",
      label: "Expired Driver Documents",
      icon: <DescriptionRoundedIcon color="primary" />,
      caption: "Drivers carrying at least one expired compliance document.",
    },
    {
      key: "driversMissingRequiredDocuments",
      label: "Missing Required Documents",
      icon: <ShieldRoundedIcon color="primary" />,
      caption: "Drivers still missing required compliance documents.",
    },
    {
      key: "totalVehicles",
      label: "Total Vehicles",
      icon: <DirectionsCarFilledRoundedIcon color="primary" />,
      caption: "Vehicle records currently managed by your tenant.",
    },
    {
      key: "activeVehicles",
      label: "Active Vehicles",
      icon: <CheckCircleRoundedIcon color="primary" />,
      caption: "Vehicles currently ready for future operational assignment.",
    },
    {
      key: "vehiclesInMaintenance",
      label: "Vehicles in Maintenance",
      icon: <BuildCircleRoundedIcon color="primary" />,
      caption:
        "Vehicles intentionally withheld from service for maintenance work.",
    },
    {
      key: "vehiclesOutOfService",
      label: "Vehicles Out of Service",
      icon: <CloseRoundedIcon color="primary" />,
      caption: "Vehicles that are currently excluded from operational use.",
    },
    {
      key: "vehiclesWithExpiredDocuments",
      label: "Expired Vehicle Documents",
      icon: <DescriptionRoundedIcon color="primary" />,
      caption: "Vehicles carrying at least one expired compliance document.",
    },
    {
      key: "vehiclesMissingRequiredDocuments",
      label: "Vehicles Missing Required Documents",
      icon: <ShieldRoundedIcon color="primary" />,
      caption:
        "Vehicles still missing required registration, insurance, or inspection documents.",
    },
    {
      key: "totalRides",
      label: "Total Rides",
      icon: <CalendarMonthRoundedIcon color="primary" />,
      caption: "All ride records currently tracked by your tenant.",
    },
    {
      key: "requestedRides",
      label: "Requested Rides",
      icon: <AssignmentTurnedInRoundedIcon color="primary" />,
      caption: "Rides currently waiting in the request and review funnel.",
    },
    {
      key: "scheduledRides",
      label: "Scheduled Rides",
      icon: <CheckCircleRoundedIcon color="primary" />,
      caption: "Rides already marked ready for future dispatch and assignment.",
    },
    {
      key: "assignedRides",
      label: "Assigned Rides",
      icon: <DirectionsCarFilledRoundedIcon color="primary" />,
      caption: "Rides with driver and vehicle assignments already in place.",
    },
    {
      key: "ridesInProgress",
      label: "Rides In Progress",
      icon: <RouteRoundedIcon color="primary" />,
      caption: "Operational rides currently moving through field execution.",
    },
    {
      key: "rideExceptions",
      label: "Ride Exceptions",
      icon: <CloseRoundedIcon color="primary" />,
      caption: "No-show, missed, and failed rides requiring follow-up.",
    },
    {
      key: "cancelledRides",
      label: "Cancelled Rides",
      icon: <CloseRoundedIcon color="primary" />,
      caption: "Rides cancelled with audit-ready operational traceability.",
    },
    {
      key: "completedRides",
      label: "Completed Rides",
      icon: <CheckCircleRoundedIcon color="primary" />,
      caption: "Rides already closed out as operationally complete.",
    },
    {
      key: "totalRoutes",
      label: "Total Routes",
      icon: <RouteRoundedIcon color="primary" />,
      caption: "Route manifests created for dispatch planning and sequencing.",
    },
    {
      key: "readyRoutes",
      label: "Ready Routes",
      icon: <AssignmentTurnedInRoundedIcon color="primary" />,
      caption: "Routes that are fully staged for active dispatch execution.",
    },
    {
      key: "routesInProgress",
      label: "Routes In Progress",
      icon: <DirectionsCarFilledRoundedIcon color="primary" />,
      caption: "Routes already started and actively running in the field.",
    },
    {
      key: "totalRecurringRideSchedules",
      label: "Recurring Schedules",
      icon: <RepeatRoundedIcon color="primary" />,
      caption: "Recurring ride templates configured for automated generation.",
    },
    {
      key: "activeRecurringRideSchedules",
      label: "Active Recurring Schedules",
      icon: <RepeatRoundedIcon color="primary" />,
      caption:
        "Recurring schedules currently eligible for future ride generation.",
    },
    {
      key: "totalInvoices",
      label: "Total Invoices",
      icon: <ReceiptLongRoundedIcon color="primary" />,
      caption:
        "Draft, issued, paid, and void billing documents managed by your tenant.",
    },
    {
      key: "draftInvoices",
      label: "Draft Invoices",
      icon: <AssignmentTurnedInRoundedIcon color="primary" />,
      caption: "Invoices still being prepared before formal issuance.",
    },
    {
      key: "issuedInvoices",
      label: "Issued Invoices",
      icon: <ReceiptLongRoundedIcon color="primary" />,
      caption: "Billing documents currently recognized as active receivables.",
    },
    {
      key: "overdueInvoices",
      label: "Overdue Invoices",
      icon: <CloseRoundedIcon color="primary" />,
      caption: "Invoices that remain unpaid past the due date threshold.",
    },
    {
      key: "paidInvoices",
      label: "Paid Invoices",
      icon: <CheckCircleRoundedIcon color="primary" />,
      caption: "Invoices already settled and closed for balance tracking.",
    },
    {
      key: "totalPaymentsRecorded",
      label: "Payments Recorded",
      icon: <AttachMoneyRoundedIcon color="primary" />,
      caption:
        "Manual payments entered and retained in the receivables workflow.",
    },
    {
      key: "partiallyPaidInvoices",
      label: "Partially Paid Invoices",
      icon: <WarningAmberRoundedIcon color="primary" />,
      caption: "Invoices that have collected cash but still require follow-up.",
    },
    {
      key: "totalCollectedAmount",
      label: "Collected Amount",
      icon: <AttachMoneyRoundedIcon color="primary" />,
      caption: "Total cash collected across non-voided payments.",
    },
    {
      key: "outstandingBalance",
      label: "Outstanding Balance",
      icon: <AttachMoneyRoundedIcon color="primary" />,
      caption: "Current unpaid balance across active invoices for the tenant.",
    },
    {
      key: "overdueAmount",
      label: "Overdue Amount",
      icon: <WarningAmberRoundedIcon color="primary" />,
      caption:
        "Receivable dollars already past due and requiring active collections attention.",
    },
  ];

  // Keep every summary metric reachable; no silent slice limit.
  companyCards.push(
    ...[
      "totalGuardians",
      "activeGuardians",
      "suspendedGuardians",
      "suspendedRiders",
      "totalOrganizations",
      "activeOrganizations",
      "suspendedOrganizations",
      "totalContracts",
      "activeContracts",
      "expiringContractsSoon",
      "totalServiceAreas",
      "activeServiceAreas",
      "suspendedDrivers",
      "suspendedVehicles",
      "totalBilledAmount",
      "currentReceivablesAmount",
      "aging1To30Amount",
      "aging31To60Amount",
      "aging61To90Amount",
      "aging90PlusAmount",
    ].map((key) => ({
      key,
      label: key
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/^./, (value) => value.toUpperCase()),
      icon: <GroupsRoundedIcon color="primary" />,
      caption:
        "Current tenant summary. Open the corresponding management page for full records.",
    })),
  );

  function formatSummaryValue(card: SummaryCard, value: unknown) {
    if (
      card.key === "outstandingBalance" ||
      card.key === "totalBilledAmount" ||
      card.key === "totalCollectedAmount" ||
      card.key === "overdueAmount" ||
      card.key === "currentReceivablesAmount" ||
      card.key === "aging1To30Amount" ||
      card.key === "aging31To60Amount" ||
      card.key === "aging61To90Amount" ||
      card.key === "aging90PlusAmount"
    ) {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
      }).format(Number(value ?? 0));
    }

    return String(value ?? 0);
  }

  useEffect(() => {
    let active = true;
    if (!canViewDashboard) {
      setPlatformSummary(null);
      setCompanySummary(null);
      setError("You do not have permission to view this dashboard.");
      return () => { active = false; };
    }
    const request = platformAdmin
      ? dashboardApi.getPlatformSummary()
      : dashboardApi.getCompanySummary();

    request
      .then((response) => {
        if (active) {
          if (platformAdmin) {
            setPlatformSummary(response as PlatformDashboardSummary);
            setCompanySummary(null);
          } else {
            setCompanySummary(response as CompanyDashboardSummary);
            setPlatformSummary(null);
          }
          setError(null);
        }
      })
      .catch(() => {
        if (active) {
          setError(
            platformAdmin
              ? "Platform dashboard data could not be loaded."
              : "Company dashboard data could not be loaded.",
          );
          setPlatformSummary(null);
          setCompanySummary(null);
        }
      });

    return () => {
      active = false;
    };
  }, [canViewDashboard, platformAdmin]);

  const priorities = [
    "totalRides",
    "ridesInProgress",
    "activeDrivers",
    "activeRiders",
  ];
  const summaryCards = platformAdmin
    ? platformCards
    : [
        ...priorities.map((key) =>
          companyCards.find((card) => card.key === key)!,
        ),
        ...companyCards.filter((card) => !priorities.includes(card.key)),
      ];
  const visibleSummaryCards = summaryCards.filter((card) => {
    const key = card.key;
    let permissions: readonly string[];
    if (platformAdmin) {
      permissions = /tenant/i.test(key)
        ? ["PLATFORM_TENANT_VIEW"]
        : /application/i.test(key)
          ? ["COMPANY_APPLICATION_VIEW"]
          : /user/i.test(key)
            ? ["PLATFORM_USER_VIEW"]
            : /featureFlag/i.test(key)
              ? ["FEATURE_FLAG_VIEW"]
              : /plan/i.test(key)
                ? ["SUBSCRIPTION_PLAN_VIEW"]
                : /subscription/i.test(key)
                  ? ["TENANT_SUBSCRIPTION_VIEW"]
                  : [];
    } else {
      permissions = /rider/i.test(key)
        ? ["RIDER_VIEW"]
        : /guardian/i.test(key)
          ? ["GUARDIAN_VIEW"]
          : /driver/i.test(key)
            ? ["DRIVER_VIEW"]
            : /vehicle/i.test(key)
              ? ["VEHICLE_VIEW"]
              : /invoice|payment|billed|collected|balance|receivable|overdue|aging/i.test(key)
                ? ["INVOICE_VIEW", "PAYMENT_VIEW", "RECEIVABLES_VIEW"]
                : /ride/i.test(key)
                  ? ["RIDE_VIEW"]
                  : /route/i.test(key)
                    ? ["ROUTE_VIEW"]
                    : /recurr/i.test(key)
                      ? ["RECURRING_RIDE_VIEW"]
                      : /organization/i.test(key)
                        ? ["ORGANIZATION_VIEW", "CONTRACT_VIEW", "SERVICE_AREA_VIEW"]
                        : /notification/i.test(key)
                          ? ["NOTIFICATION_VIEW"]
                          : /compliance/i.test(key)
                            ? ["COMPLIANCE_VIEW"]
                            : /incident/i.test(key)
                              ? ["INCIDENT_VIEW"]
                              : /report/i.test(key)
                                ? ["REPORT_VIEW"]
                                : /settings/i.test(key)
                                  ? ["COMPANY_SETTINGS_VIEW"]
                                  : /user/i.test(key)
                                    ? ["USER_VIEW"]
                                    : [];
    }
    return hasAnyPermission(permissions);
  });
  const metricGroups = [
    ...new Set(
      visibleSummaryCards.slice(4).map((card) => dashboardMetricGroup(card.key)),
    ),
  ];
  const summary = platformAdmin ? platformSummary : companySummary;
  const recentActivity = summary?.recentActivity ?? [];
  const metricValue = (key: string) => {
    const value = summary?.[key as keyof typeof summary];
    return typeof value === "number" ? value : 0;
  };
  const pulseItems = platformAdmin
    ? [
        {
          label: "Active tenants",
          value: metricValue("activeTenants"),
          color: "success" as const,
          permission: "PLATFORM_TENANT_VIEW",
        },
        {
          label: "Pending applications",
          value: metricValue("pendingApplications"),
          color: "warning" as const,
          permission: "COMPANY_APPLICATION_VIEW",
        },
        {
          label: "Active subscriptions",
          value: metricValue("activeSubscriptions"),
          color: "primary" as const,
          permission: "TENANT_SUBSCRIPTION_VIEW",
        },
        {
          label: "Suspended tenants",
          value: metricValue("suspendedTenants"),
          color: "error" as const,
          permission: "PLATFORM_TENANT_VIEW",
        },
      ]
    : [
        {
          label: "Active riders",
          value: metricValue("activeRiders"),
          color: "primary" as const,
          permission: "RIDER_VIEW",
        },
        {
          label: "Active drivers",
          value: metricValue("activeDrivers"),
          color: "success" as const,
          permission: "DRIVER_VIEW",
        },
        {
          label: "Active vehicles",
          value: metricValue("activeVehicles"),
          color: "secondary" as const,
          permission: "VEHICLE_VIEW",
        },
        {
          label: "Open compliance issues",
          value: metricValue("openComplianceIssues"),
          color: "warning" as const,
          permission: "COMPLIANCE_VIEW",
        },
      ];

  return (
    <Stack spacing={3}>
      <PageHero
        eyebrow={
          platformAdmin
            ? "Platform administration"
            : "Back office"
        }
        title={
          platformAdmin
            ? "Run every tenant from one clear control surface."
            : "Operations overview"
        }
        description={
          platformAdmin
            ? "Monitor tenant health, subscriptions, onboarding demand, and access governance across the whole platform."
            : "See dispatch readiness, compliance risk, billing posture, and the people who need attention—all in one place."
        }
      >
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            gap: 1.25,
            maxWidth: { lg: 540 },
          }}
        >
          {platformAdmin ? (
            <>
              {hasPermission("COMPANY_APPLICATION_VIEW") ? <Button
                component={RouterLink}
                to="/platform/company-applications"
                variant="contained"
              >
                Review Company Applications
              </Button> : null}
              {hasPermission("PLATFORM_USER_VIEW") ? <Button
                component={RouterLink}
                to="/platform/users"
                variant="outlined"
              >
                Manage Users
              </Button> : null}
              {hasPermission("PLATFORM_TENANT_VIEW") ? <Button
                component={RouterLink}
                to="/platform/tenants"
                variant="outlined"
              >
                View tenants
              </Button> : null}
            </>
          ) : (
            <>
              {hasPermission("USER_VIEW") ? <Button
                component={RouterLink}
                to="/company/users"
                variant="contained"
              >
                Manage Users
              </Button> : null}
              {hasPermission("DRIVER_VIEW") ? <Button
                component={RouterLink}
                to="/company/drivers"
                variant="outlined"
              >
                Manage Drivers
              </Button> : null}
              {hasPermission("DISPATCH_BOARD_VIEW") ? <Button
                component={RouterLink}
                to="/company/dispatch"
                variant="outlined"
              >
                Open Dispatch Board
              </Button> : null}
              {hasPermission("RIDE_VIEW") ? <Button
                component={RouterLink}
                to="/company/rides"
                variant="outlined"
              >
                Manage rides
              </Button> : null}
              {hasPermission("INCIDENT_VIEW") ? <Button
                component={RouterLink}
                to="/company/incidents"
                variant="outlined"
              >
                Review incidents
              </Button> : null}
            </>
          )}
        </Box>
      </PageHero>

      {error ? <Alert severity="error">{error}</Alert> : null}

      <Box
        sx={{
          display: "grid",
          gap: 3,
          gridTemplateColumns: {
            xs: "1fr",
            lg: "1fr",
          },
        }}
      >
        <Box
          sx={{
            display: "grid",
            gap: 2,
            gridTemplateColumns: {
              xs: "repeat(2,minmax(0,1fr))",
              md: "repeat(4,minmax(0,1fr))",
            },
          }}
        >
          {visibleSummaryCards.slice(0, 4).map((card) => (
            <MetricCard
              key={`primary-${card.key}`}
              icon={card.icon}
              label={card.label}
              value={
                summary ? (
                  formatSummaryValue(
                    card,
                    summary[card.key as keyof typeof summary],
                  )
                ) : (
                  <Skeleton width={56} />
                )
              }
            />
          ))}
        </Box>
        <OperationsPulse
          title={platformAdmin ? "Platform health" : "Capacity and alerts"}
          description={
            platformAdmin
              ? "Live distribution across core governance signals."
              : "Current staff, vehicle and compliance counts."
          }
          items={pulseItems
            .filter((item) => hasPermission(item.permission))
            .map(({ permission: _permission, ...item }) => item)}
        />
      </Box>

      {!platformAdmin ? <OnboardingChecklist /> : null}
      <Stack spacing={2}>
        {(platformAdmin ? ["Platform metrics"] : metricGroups).map((group) => (
          <Accordion
            key={group}
            defaultExpanded={
              platformAdmin ||
              group === "Riders and guardians" ||
              group === "Drivers and fleet"
            }
          >
            <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>
              <Typography variant="h5">{group}</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <Box
                sx={{
                  display: "grid",
                  gap: 2,
                  gridTemplateColumns: {
                    xs: "1fr",
                    sm: "repeat(2,minmax(0,1fr))",
                    lg: "repeat(3,minmax(0,1fr))",
                  },
                }}
              >
                {visibleSummaryCards
                  .slice(4)
                  .filter(
                    (card) =>
                      platformAdmin || dashboardMetricGroup(card.key) === group,
                  )
                  .map((card) => (
                    <MetricCard
                      key={card.key}
                      icon={card.icon}
                      label={card.label}
                      caption={card.caption}
                      value={
                        summary ? (
                          formatSummaryValue(
                            card,
                            summary[card.key as keyof typeof summary],
                          )
                        ) : (
                          <Skeleton width={56} />
                        )
                      }
                    />
                  ))}
              </Box>
            </AccordionDetails>
          </Accordion>
        ))}
      </Stack>

      {hasPermission("AUDIT_LOG_VIEW") ? (
        <Button
          component={RouterLink}
          to={platformAdmin ? "/platform/audit-logs" : "/company/audit-logs"}
          sx={{ alignSelf: "flex-start" }}
        >
          View all historical activity
        </Button>
      ) : null}
      <Box
        sx={{
          display: "grid",
          alignItems: "start",
          gap: 3,
          gridTemplateColumns: {
            xs: "1fr",
            lg: "minmax(0, 1.4fr) minmax(320px, 0.9fr)",
          },
        }}
      >
        {hasPermission("AUDIT_LOG_VIEW") ? <RecentActivityList
          title={
            platformAdmin
              ? "Recent Platform Activity"
              : "Recent Company Activity"
          }
          description={
            platformAdmin
              ? "Recent tenant, user, and application governance changes across the platform."
              : "Recent tenant-scoped operational, relationship, financial and administrative activity. Open all historical activity for the complete recorded trail."
          }
          items={recentActivity}
        /> : null}
        <PageCard>
          <Stack spacing={2.5}>
            <Stack spacing={0.5}>
              <Typography variant="h5">Quick actions</Typography>
              <Typography color="text.secondary">
                {platformAdmin
                  ? "Use the highest-signal work queues to keep onboarding, access, and compliance moving."
                  : "Use the highest-signal work queues to keep rider, fleet, and tenant governance current."}
              </Typography>
            </Stack>
            <Stack sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" }, "& > .MuiButton-root": { justifyContent: "flex-start", textAlign: "left", fontSize: ".78rem" }, "& > .MuiButton-root:first-of-type": { gridColumn: "1 / -1" } }}>
              {platformAdmin ? (
                <>
                  {hasPermission("PLATFORM_TENANT_VIEW") ? <Button
                    component={RouterLink}
                    to="/platform/tenants"
                    variant="contained"
                    startIcon={<ApartmentRoundedIcon />}
                  >
                    Review Tenant Portfolio
                  </Button> : null}
                  {hasPermission("COMPANY_APPLICATION_VIEW") ? <Button
                    component={RouterLink}
                    to="/platform/company-applications"
                    variant="outlined"
                    startIcon={<AssignmentTurnedInRoundedIcon />}
                  >
                    Clear Application Queue
                  </Button> : null}
                  {hasPermission("AUDIT_LOG_VIEW") ? <Button
                    component={RouterLink}
                    to="/platform/audit-logs"
                    variant="outlined"
                    startIcon={<ShieldRoundedIcon />}
                  >
                    Inspect Governance Trail
                  </Button> : null}
                </>
              ) : (
                <>
                  {hasPermission("DISPATCH_BOARD_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/dispatch"
                    variant="contained"
                    startIcon={<DirectionsCarFilledRoundedIcon />}
                  >
                    Open Dispatch Board
                  </Button> : null}
                  {hasPermission("ROUTE_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/routes"
                    variant="outlined"
                    startIcon={<RouteRoundedIcon />}
                  >
                    Review Routes
                  </Button> : null}
                  {hasPermission("RIDER_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/riders"
                    variant="outlined"
                    startIcon={<AccessibleRoundedIcon />}
                  >
                    Manage Riders
                  </Button> : null}
                  {hasPermission("GUARDIAN_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/guardians"
                    variant="outlined"
                    startIcon={<ContactPhoneRoundedIcon />}
                  >
                    Manage Guardians
                  </Button> : null}
                  {hasPermission("USER_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/users"
                    variant="outlined"
                    startIcon={<GroupsRoundedIcon />}
                  >
                    Review Tenant Users
                  </Button> : null}
                  {hasPermission("DRIVER_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/drivers"
                    variant="outlined"
                    startIcon={<BadgeRoundedIcon />}
                  >
                    Review Drivers
                  </Button> : null}
                  {hasPermission("PRICING_RULE_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/pricing-rules"
                    variant="outlined"
                    startIcon={<AttachMoneyRoundedIcon />}
                  >
                    Manage Pricing Rules
                  </Button> : null}
                  {hasPermission("INVOICE_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/invoices"
                    variant="outlined"
                    startIcon={<ReceiptLongRoundedIcon />}
                  >
                    Manage Invoices
                  </Button> : null}
                  {hasPermission("VEHICLE_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/vehicles"
                    variant="outlined"
                    startIcon={<DirectionsCarFilledRoundedIcon />}
                  >
                    Manage Vehicles
                  </Button> : null}
                  {hasPermission("VEHICLE_DOCUMENT_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/vehicles"
                    variant="outlined"
                    startIcon={<DescriptionRoundedIcon />}
                  >
                    Manage Vehicle Documents
                  </Button> : null}
                  {hasPermission("INCIDENT_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/incidents"
                    variant="outlined"
                    startIcon={<ReportProblemRoundedIcon />}
                  >
                    Review Incidents
                  </Button> : null}
                  {hasPermission("REPORT_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/reports"
                    variant="outlined"
                    startIcon={<ReceiptLongRoundedIcon />}
                  >
                    Run Reports
                  </Button> : null}
                  {hasPermission("COMPANY_SETTINGS_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/settings"
                    variant="outlined"
                    startIcon={<SettingsRoundedIcon />}
                  >
                    Review Settings
                  </Button> : null}
                  {hasPermission("AUDIT_LOG_VIEW") ? <Button
                    component={RouterLink}
                    to="/company/audit-logs"
                    variant="outlined"
                    startIcon={<ShieldRoundedIcon />}
                  >
                    Inspect Audit Trail
                  </Button> : null}
                </>
              )}
            </Stack>
          </Stack>
        </PageCard>
      </Box>
    </Stack>
  );
}
