package com.transportplatform.tms.features.role.domain;

public enum PermissionDomain {
    PLATFORM_ADMINISTRATION("Platform administration"),
    TENANT_MANAGEMENT("Tenant management"),
    COMPANY_APPLICATIONS("Company applications"),
    USER_MANAGEMENT("User management"),
    ROLE_MANAGEMENT("Role management"),
    DASHBOARD("Dashboard"),
    DRIVERS("Drivers"),
    VEHICLES("Vehicles"),
    RIDERS("Riders"),
    GUARDIANS("Guardians"),
    ORGANIZATIONS("Organizations"),
    CONTRACTS("Contracts"),
    SERVICE_AREAS("Service areas"),
    RIDES("Rides"),
    RECURRING_RIDES("Recurring rides"),
    DISPATCH("Dispatch"),
    ROUTES("Routes"),
    PRICING_RULES("Pricing rules"),
    INVOICES("Invoices"),
    PAYMENTS("Payments"),
    RECEIVABLES("Receivables"),
    DRIVER_EARNINGS("Driver earnings"),
    DRIVER_PAYOUTS("Driver payouts"),
    COMPLIANCE("Compliance"),
    INCIDENTS("Incidents"),
    NOTIFICATIONS("Notifications"),
    REPORTS("Reports"),
    AUDIT_LOGS("Audit logs"),
    COMPANY_SETTINGS("Company settings"),
    SUBSCRIPTION_MANAGEMENT("Subscription management"),
    SUBSCRIPTION_BILLING("Subscription billing"),
    FEATURE_FLAGS("Feature flags"),
    LEGAL_DOCUMENTS("Platform legal documents"),
    PRIVACY_RETENTION("Privacy and retention"),
    DRIVER_PORTAL("Driver portal"),
    RIDER_GUARDIAN_PORTAL("Rider and guardian portal"),
    ORGANIZATION_PORTAL("Organization portal");

    private final String displayName;

    PermissionDomain(String displayName) {
        this.displayName = displayName;
    }

    public String displayName() {
        return displayName;
    }
}
