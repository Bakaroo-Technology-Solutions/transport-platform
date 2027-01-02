package com.transportplatform.tms.features.role.domain;

import java.util.Set;

public enum TransportPermission {
    PLATFORM_TENANT_VIEW(PermissionDomain.PLATFORM_ADMINISTRATION, "VIEW", "View tenant records in platform administration.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_TENANT_CREATE(PermissionDomain.PLATFORM_ADMINISTRATION, "CREATE", "Create a tenant.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_TENANT_UPDATE(PermissionDomain.PLATFORM_ADMINISTRATION, "UPDATE", "Update platform-managed tenant settings.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_TENANT_SUSPEND(PermissionDomain.PLATFORM_ADMINISTRATION, "SUSPEND", "Suspend tenant access.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_TENANT_REACTIVATE(PermissionDomain.PLATFORM_ADMINISTRATION, "REACTIVATE", "Reactivate a suspended tenant.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_USER_VIEW(PermissionDomain.PLATFORM_ADMINISTRATION, "VIEW", "View platform-managed user accounts.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_USER_CREATE(PermissionDomain.PLATFORM_ADMINISTRATION, "CREATE", "Create a platform-managed user account.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_USER_UPDATE(PermissionDomain.PLATFORM_ADMINISTRATION, "UPDATE", "Update a platform-managed user account.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_USER_SUSPEND(PermissionDomain.PLATFORM_ADMINISTRATION, "SUSPEND", "Suspend a platform-managed user account.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_USER_RESET_PASSWORD(PermissionDomain.PLATFORM_ADMINISTRATION, "RESET_PASSWORD", "Reset the password for a platform-managed user account.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_USER_DEACTIVATE(PermissionDomain.PLATFORM_ADMINISTRATION, "DEACTIVATE", "Deactivate a platform-managed user account.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_USER_ASSIGN_ROLE(PermissionDomain.PLATFORM_ADMINISTRATION, "ASSIGN_ROLE", "Assign an existing platform or tenant system role.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_DASHBOARD_VIEW(PermissionDomain.PLATFORM_ADMINISTRATION, "VIEW_DASHBOARD", "View platform-wide operational dashboard data.", PermissionSensitivity.ADMINISTRATIVE),

    TENANT_PROFILE_VIEW(PermissionDomain.TENANT_MANAGEMENT, "VIEW", "View the current tenant profile.", PermissionSensitivity.ADMINISTRATIVE),
    TENANT_PROFILE_UPDATE(PermissionDomain.TENANT_MANAGEMENT, "UPDATE", "Update the current tenant profile.", PermissionSensitivity.ADMINISTRATIVE),
    TENANT_MODULE_VIEW(PermissionDomain.TENANT_MANAGEMENT, "VIEW_MODULES", "View modules enabled for the current tenant.", PermissionSensitivity.ADMINISTRATIVE),

    COMPANY_APPLICATION_VIEW(PermissionDomain.COMPANY_APPLICATIONS, "VIEW", "View company onboarding applications.", PermissionSensitivity.ADMINISTRATIVE),
    COMPANY_APPLICATION_REVIEW(PermissionDomain.COMPANY_APPLICATIONS, "REVIEW", "Move a verified company onboarding application into administrator review.", PermissionSensitivity.ADMINISTRATIVE),
    COMPANY_APPLICATION_APPROVE(PermissionDomain.COMPANY_APPLICATIONS, "APPROVE", "Approve a company onboarding application.", PermissionSensitivity.ADMINISTRATIVE, PermissionSensitivity.APPROVAL),
    COMPANY_APPLICATION_REJECT(PermissionDomain.COMPANY_APPLICATIONS, "REJECT", "Reject a company onboarding application.", PermissionSensitivity.ADMINISTRATIVE, PermissionSensitivity.APPROVAL),

    USER_VIEW(PermissionDomain.USER_MANAGEMENT, "VIEW", "View users within the current tenant.", PermissionSensitivity.ADMINISTRATIVE),
    USER_CREATE(PermissionDomain.USER_MANAGEMENT, "CREATE", "Create a user within the current tenant.", PermissionSensitivity.ADMINISTRATIVE),
    USER_UPDATE(PermissionDomain.USER_MANAGEMENT, "UPDATE", "Update a user within the current tenant.", PermissionSensitivity.ADMINISTRATIVE),
    USER_SUSPEND(PermissionDomain.USER_MANAGEMENT, "SUSPEND", "Suspend a user within the current tenant.", PermissionSensitivity.ADMINISTRATIVE),
    USER_RESET_PASSWORD(PermissionDomain.USER_MANAGEMENT, "RESET_PASSWORD", "Reset the password for a user within the current tenant.", PermissionSensitivity.ADMINISTRATIVE),
    USER_DEACTIVATE(PermissionDomain.USER_MANAGEMENT, "DEACTIVATE", "Deactivate a user within the current tenant.", PermissionSensitivity.ADMINISTRATIVE),
    USER_REACTIVATE(PermissionDomain.USER_MANAGEMENT, "REACTIVATE", "Reactivate a user within the current tenant.", PermissionSensitivity.ADMINISTRATIVE),
    USER_ASSIGN_ROLE(PermissionDomain.USER_MANAGEMENT, "ASSIGN_ROLE", "Assign an allowed system role to a tenant user.", PermissionSensitivity.ADMINISTRATIVE),

    ROLE_VIEW(PermissionDomain.ROLE_MANAGEMENT, "VIEW", "View the system role catalog and its permission templates.", PermissionSensitivity.ADMINISTRATIVE),
    ROLE_CREATE(PermissionDomain.ROLE_MANAGEMENT, "CREATE", "Create a tenant-defined role from individually selected permissions.", PermissionSensitivity.ADMINISTRATIVE),
    ROLE_UPDATE(PermissionDomain.ROLE_MANAGEMENT, "UPDATE", "Update a tenant-defined role and its individually selected permissions.", PermissionSensitivity.ADMINISTRATIVE),
    ROLE_DEACTIVATE(PermissionDomain.ROLE_MANAGEMENT, "DEACTIVATE", "Deactivate a tenant-defined role.", PermissionSensitivity.ADMINISTRATIVE),
    ROLE_ASSIGN(PermissionDomain.ROLE_MANAGEMENT, "ASSIGN", "Request or perform an allowed role assignment.", PermissionSensitivity.ADMINISTRATIVE),
    ROLE_REVOKE(PermissionDomain.ROLE_MANAGEMENT, "REVOKE", "Revoke a role assignment within the authorized scope.", PermissionSensitivity.ADMINISTRATIVE),
    ROLE_APPROVE_ASSIGNMENT(PermissionDomain.ROLE_MANAGEMENT, "APPROVE_ASSIGNMENT", "Approve a sensitive role assignment requested by another authorized user.", PermissionSensitivity.ADMINISTRATIVE, PermissionSensitivity.APPROVAL),

    DASHBOARD_VIEW(PermissionDomain.DASHBOARD, "VIEW", "View the current tenant dashboard.", PermissionSensitivity.ADMINISTRATIVE),

    DRIVER_VIEW(PermissionDomain.DRIVERS, "VIEW", "View driver records within the current tenant."),
    DRIVER_CREATE(PermissionDomain.DRIVERS, "CREATE", "Create a driver record within the current tenant."),
    DRIVER_UPDATE(PermissionDomain.DRIVERS, "UPDATE", "Update a driver record within the current tenant."),
    DRIVER_SUSPEND(PermissionDomain.DRIVERS, "SUSPEND", "Suspend a driver from operational work."),
    DRIVER_ASSIGN_VEHICLE(PermissionDomain.DRIVERS, "ASSIGN_VEHICLE", "Assign an eligible vehicle to a driver."),
    DRIVER_DOCUMENT_VIEW(PermissionDomain.DRIVERS, "VIEW_DOCUMENT", "View driver document metadata and verification status.", PermissionSensitivity.PRIVACY),
    DRIVER_DOCUMENT_CREATE(PermissionDomain.DRIVERS, "CREATE_DOCUMENT", "Create metadata for a driver compliance document.", PermissionSensitivity.PRIVACY),
    DRIVER_DOCUMENT_UPLOAD(PermissionDomain.DRIVERS, "UPLOAD_DOCUMENT", "Upload a file for a driver's compliance document.", PermissionSensitivity.PRIVACY),
    DRIVER_DOCUMENT_UPDATE(PermissionDomain.DRIVERS, "UPDATE_DOCUMENT", "Update metadata for a driver's compliance document.", PermissionSensitivity.PRIVACY),
    DRIVER_DOCUMENT_ACTIVATE(PermissionDomain.DRIVERS, "ACTIVATE_DOCUMENT", "Activate an eligible driver compliance document.", PermissionSensitivity.PRIVACY),
    DRIVER_DOCUMENT_ARCHIVE(PermissionDomain.DRIVERS, "ARCHIVE_DOCUMENT", "Archive a driver compliance document while retaining its history.", PermissionSensitivity.PRIVACY),
    DRIVER_DOCUMENT_REVIEW(PermissionDomain.DRIVERS, "REVIEW_DOCUMENT", "Review and decide the verification status of a driver document.", PermissionSensitivity.APPROVAL, PermissionSensitivity.PRIVACY),

    VEHICLE_VIEW(PermissionDomain.VEHICLES, "VIEW", "View vehicles within the current tenant."),
    VEHICLE_CREATE(PermissionDomain.VEHICLES, "CREATE", "Create a vehicle record within the current tenant."),
    VEHICLE_UPDATE(PermissionDomain.VEHICLES, "UPDATE", "Update a vehicle record within the current tenant."),
    VEHICLE_DELETE(PermissionDomain.VEHICLES, "DELETE", "Delete an eligible vehicle record."),
    VEHICLE_ACTIVATE(PermissionDomain.VEHICLES, "ACTIVATE", "Activate a vehicle for operational use."),
    VEHICLE_SUSPEND(PermissionDomain.VEHICLES, "SUSPEND", "Suspend a vehicle from operational use."),
    VEHICLE_ASSIGN_DRIVER(PermissionDomain.VEHICLES, "ASSIGN_DRIVER", "Assign an eligible driver to a vehicle."),
    VEHICLE_DOCUMENT_VIEW(PermissionDomain.VEHICLES, "VIEW_DOCUMENT", "View vehicle document metadata and verification status.", PermissionSensitivity.PRIVACY),
    VEHICLE_DOCUMENT_CREATE(PermissionDomain.VEHICLES, "CREATE_DOCUMENT", "Create metadata for a vehicle compliance document.", PermissionSensitivity.PRIVACY),
    VEHICLE_DOCUMENT_UPLOAD(PermissionDomain.VEHICLES, "UPLOAD_DOCUMENT", "Upload a file for a vehicle compliance document.", PermissionSensitivity.PRIVACY),
    VEHICLE_DOCUMENT_UPDATE(PermissionDomain.VEHICLES, "UPDATE_DOCUMENT", "Update metadata for a vehicle compliance document.", PermissionSensitivity.PRIVACY),
    VEHICLE_DOCUMENT_ACTIVATE(PermissionDomain.VEHICLES, "ACTIVATE_DOCUMENT", "Activate an eligible vehicle compliance document.", PermissionSensitivity.PRIVACY),
    VEHICLE_DOCUMENT_ARCHIVE(PermissionDomain.VEHICLES, "ARCHIVE_DOCUMENT", "Archive a vehicle compliance document while retaining its history.", PermissionSensitivity.PRIVACY),
    VEHICLE_DOCUMENT_REVIEW(PermissionDomain.VEHICLES, "REVIEW_DOCUMENT", "Review and decide the verification status of a vehicle document.", PermissionSensitivity.APPROVAL, PermissionSensitivity.PRIVACY),

    RIDER_VIEW(PermissionDomain.RIDERS, "VIEW", "View rider records within the current tenant."),
    RIDER_CREATE(PermissionDomain.RIDERS, "CREATE", "Create a rider record within the current tenant."),
    RIDER_UPDATE(PermissionDomain.RIDERS, "UPDATE", "Update a rider record within the current tenant."),
    RIDER_SUSPEND(PermissionDomain.RIDERS, "SUSPEND", "Suspend a rider account or service relationship."),

    GUARDIAN_VIEW(PermissionDomain.GUARDIANS, "VIEW", "View guardian records within the current tenant."),
    GUARDIAN_CREATE(PermissionDomain.GUARDIANS, "CREATE", "Create a guardian record within the current tenant."),
    GUARDIAN_UPDATE(PermissionDomain.GUARDIANS, "UPDATE", "Update a guardian record within the current tenant."),
    GUARDIAN_SUSPEND(PermissionDomain.GUARDIANS, "SUSPEND", "Suspend a guardian account or service relationship."),
    GUARDIAN_LINK_RIDER(PermissionDomain.GUARDIANS, "LINK_RIDER", "Link a rider to a verified guardian relationship.", PermissionSensitivity.PRIVACY),
    GUARDIAN_UNLINK_RIDER(PermissionDomain.GUARDIANS, "UNLINK_RIDER", "Remove an existing guardian-to-rider relationship.", PermissionSensitivity.PRIVACY),

    ORGANIZATION_VIEW(PermissionDomain.ORGANIZATIONS, "VIEW", "View organizations within the current tenant."),
    ORGANIZATION_CREATE(PermissionDomain.ORGANIZATIONS, "CREATE", "Create an organization within the current tenant."),
    ORGANIZATION_UPDATE(PermissionDomain.ORGANIZATIONS, "UPDATE", "Update an organization within the current tenant."),
    ORGANIZATION_DEACTIVATE(PermissionDomain.ORGANIZATIONS, "DEACTIVATE", "Deactivate an organization without deleting its history."),

    CONTRACT_VIEW(PermissionDomain.CONTRACTS, "VIEW", "View organization service contracts."),
    CONTRACT_CREATE(PermissionDomain.CONTRACTS, "CREATE", "Create a draft organization service contract."),
    CONTRACT_UPDATE(PermissionDomain.CONTRACTS, "UPDATE", "Update an eligible draft contract."),
    CONTRACT_APPROVE(PermissionDomain.CONTRACTS, "APPROVE", "Approve a contract for service.", PermissionSensitivity.APPROVAL, PermissionSensitivity.FINANCIAL),
    CONTRACT_TERMINATE(PermissionDomain.CONTRACTS, "TERMINATE", "Terminate an active contract.", PermissionSensitivity.FINANCIAL),

    SERVICE_AREA_VIEW(PermissionDomain.SERVICE_AREAS, "VIEW", "View service areas within the current tenant."),
    SERVICE_AREA_CREATE(PermissionDomain.SERVICE_AREAS, "CREATE", "Create a service area."),
    SERVICE_AREA_UPDATE(PermissionDomain.SERVICE_AREAS, "UPDATE", "Update service area coverage and service types."),
    SERVICE_AREA_DELETE(PermissionDomain.SERVICE_AREAS, "DELETE", "Delete an eligible service area."),
    SERVICE_AREA_ACTIVATE(PermissionDomain.SERVICE_AREAS, "ACTIVATE", "Activate a service area."),

    RIDE_VIEW(PermissionDomain.RIDES, "VIEW", "View rides within the current tenant and permitted resource scope."),
    RIDE_CREATE(PermissionDomain.RIDES, "CREATE", "Create a ride for an eligible tenant rider."),
    RIDE_UPDATE(PermissionDomain.RIDES, "UPDATE", "Update a ride while preserving its lifecycle rules."),
    RIDE_ASSIGN(PermissionDomain.RIDES, "ASSIGN", "Assign a driver and vehicle to a ride."),
    RIDE_CANCEL(PermissionDomain.RIDES, "CANCEL", "Cancel a ride subject to its lifecycle rules."),
    RIDE_COMPLETE(PermissionDomain.RIDES, "COMPLETE", "Complete a ride through an authorized operational workflow."),

    RECURRING_RIDE_VIEW(PermissionDomain.RECURRING_RIDES, "VIEW", "View recurring ride schedules."),
    RECURRING_RIDE_CREATE(PermissionDomain.RECURRING_RIDES, "CREATE", "Create a recurring ride schedule."),
    RECURRING_RIDE_UPDATE(PermissionDomain.RECURRING_RIDES, "UPDATE", "Update an eligible recurring ride schedule."),
    RECURRING_RIDE_CANCEL(PermissionDomain.RECURRING_RIDES, "CANCEL", "Cancel a recurring ride schedule."),
    RECURRING_RIDE_GENERATE(PermissionDomain.RECURRING_RIDES, "GENERATE_INSTANCES", "Generate ride instances from an eligible recurring schedule."),

    DISPATCH_BOARD_VIEW(PermissionDomain.DISPATCH, "VIEW_BOARD", "View the tenant dispatch board."),
    DISPATCH_ASSIGN(PermissionDomain.DISPATCH, "ASSIGN", "Assign a ride or route to an eligible driver."),
    DISPATCH_REASSIGN(PermissionDomain.DISPATCH, "REASSIGN", "Reassign an existing dispatch assignment."),
    DISPATCH_RESCHEDULE(PermissionDomain.DISPATCH, "RESCHEDULE", "Reschedule a dispatched ride."),
    DISPATCH_OPTIMIZE(PermissionDomain.DISPATCH, "OPTIMIZE", "Run an authorized dispatch optimization operation."),

    ROUTE_VIEW(PermissionDomain.ROUTES, "VIEW", "View routes within the current tenant."),
    ROUTE_CREATE(PermissionDomain.ROUTES, "CREATE", "Create a route within the current tenant."),
    ROUTE_UPDATE(PermissionDomain.ROUTES, "UPDATE", "Update a route and its stops."),
    ROUTE_DELETE(PermissionDomain.ROUTES, "DELETE", "Delete an eligible route."),
    ROUTE_ASSIGN_RESOURCES(PermissionDomain.ROUTES, "ASSIGN_RESOURCES", "Assign drivers and vehicles to a route."),
    ROUTE_ACTIVATE(PermissionDomain.ROUTES, "ACTIVATE", "Activate a route for service."),

    PRICING_RULE_VIEW(PermissionDomain.PRICING_RULES, "VIEW", "View tenant pricing rules."),
    PRICING_RULE_CREATE(PermissionDomain.PRICING_RULES, "CREATE", "Create a draft tenant pricing rule.", PermissionSensitivity.FINANCIAL),
    PRICING_RULE_UPDATE(PermissionDomain.PRICING_RULES, "UPDATE", "Update an eligible tenant pricing rule.", PermissionSensitivity.FINANCIAL),
    PRICING_RULE_ACTIVATE(PermissionDomain.PRICING_RULES, "ACTIVATE", "Activate a pricing rule.", PermissionSensitivity.FINANCIAL),
    PRICING_RULE_SUSPEND(PermissionDomain.PRICING_RULES, "SUSPEND", "Suspend an active pricing rule.", PermissionSensitivity.FINANCIAL),
    PRICING_RULE_DEACTIVATE(PermissionDomain.PRICING_RULES, "DEACTIVATE", "Deactivate an eligible pricing rule.", PermissionSensitivity.FINANCIAL),

    INVOICE_VIEW(PermissionDomain.INVOICES, "VIEW", "View tenant invoices and permitted invoice details.", PermissionSensitivity.FINANCIAL),
    INVOICE_CREATE(PermissionDomain.INVOICES, "CREATE", "Create or generate a tenant invoice.", PermissionSensitivity.FINANCIAL),
    INVOICE_UPDATE(PermissionDomain.INVOICES, "UPDATE", "Update an eligible tenant invoice.", PermissionSensitivity.FINANCIAL),
    INVOICE_ISSUE(PermissionDomain.INVOICES, "ISSUE", "Issue a draft invoice to its bill-to party.", PermissionSensitivity.FINANCIAL),
    INVOICE_CANCEL(PermissionDomain.INVOICES, "CANCEL", "Cancel an eligible invoice.", PermissionSensitivity.FINANCIAL),
    INVOICE_VOID(PermissionDomain.INVOICES, "VOID", "Void an eligible invoice with a reason.", PermissionSensitivity.FINANCIAL, PermissionSensitivity.APPROVAL),
    INVOICE_EXPORT(PermissionDomain.INVOICES, "EXPORT", "Export tenant invoice data.", PermissionSensitivity.FINANCIAL, PermissionSensitivity.PRIVACY),

    PAYMENT_VIEW(PermissionDomain.PAYMENTS, "VIEW", "View tenant payment records.", PermissionSensitivity.FINANCIAL),
    PAYMENT_PREVIEW(PermissionDomain.PAYMENTS, "PREVIEW", "Preview payment allocation without applying it.", PermissionSensitivity.FINANCIAL),
    PAYMENT_RECORD(PermissionDomain.PAYMENTS, "RECORD", "Record a tenant payment.", PermissionSensitivity.FINANCIAL),
    PAYMENT_UPDATE(PermissionDomain.PAYMENTS, "UPDATE", "Update an eligible tenant payment record.", PermissionSensitivity.FINANCIAL),
    PAYMENT_APPLY(PermissionDomain.PAYMENTS, "APPLY", "Apply a recorded payment to eligible invoices.", PermissionSensitivity.FINANCIAL),
    PAYMENT_VOID(PermissionDomain.PAYMENTS, "VOID", "Void an eligible payment.", PermissionSensitivity.FINANCIAL, PermissionSensitivity.APPROVAL),

    RECEIVABLES_VIEW(PermissionDomain.RECEIVABLES, "VIEW", "View tenant receivables and aging summaries.", PermissionSensitivity.FINANCIAL),
    RECEIVABLES_COLLECTION_NOTE_VIEW(PermissionDomain.RECEIVABLES, "VIEW_COLLECTION_NOTES", "View collection notes for an eligible invoice.", PermissionSensitivity.FINANCIAL),
    RECEIVABLES_COLLECTION_NOTE_CREATE(PermissionDomain.RECEIVABLES, "CREATE_COLLECTION_NOTE", "Add a collection note to an eligible invoice.", PermissionSensitivity.FINANCIAL),

    DRIVER_EARNINGS_VIEW(PermissionDomain.DRIVER_EARNINGS, "VIEW", "View tenant driver earnings and ledger summaries.", PermissionSensitivity.FINANCIAL),
    DRIVER_EARNINGS_VIEW_OWN(PermissionDomain.DRIVER_EARNINGS, "VIEW_OWN", "View only the authenticated driver's earnings summary.", PermissionSensitivity.FINANCIAL),
    DRIVER_EARNINGS_ADJUST(PermissionDomain.DRIVER_EARNINGS, "ADJUST", "Request or apply an authorized driver earnings adjustment.", PermissionSensitivity.FINANCIAL, PermissionSensitivity.APPROVAL),
    DRIVER_EARNINGS_APPROVE(PermissionDomain.DRIVER_EARNINGS, "APPROVE", "Approve a calculated or adjusted driver earnings entry.", PermissionSensitivity.FINANCIAL, PermissionSensitivity.APPROVAL),
    DRIVER_EARNINGS_RECALCULATE(PermissionDomain.DRIVER_EARNINGS, "RECALCULATE", "Recalculate an eligible driver earnings entry.", PermissionSensitivity.FINANCIAL),
    DRIVER_EARNINGS_RATE_UPDATE(PermissionDomain.DRIVER_EARNINGS, "UPDATE_RATE", "Update the tenant driver earnings rate.", PermissionSensitivity.FINANCIAL, PermissionSensitivity.ADMINISTRATIVE),

    DRIVER_PAYOUT_VIEW(PermissionDomain.DRIVER_PAYOUTS, "VIEW", "View tenant driver payout records.", PermissionSensitivity.FINANCIAL),
    DRIVER_PAYOUT_VIEW_OWN(PermissionDomain.DRIVER_PAYOUTS, "VIEW_OWN", "View only the authenticated driver's payout records.", PermissionSensitivity.FINANCIAL),
    DRIVER_PAYOUT_RECORD(PermissionDomain.DRIVER_PAYOUTS, "RECORD", "Record a tenant driver payout.", PermissionSensitivity.FINANCIAL),
    DRIVER_PAYOUT_REVERSE(PermissionDomain.DRIVER_PAYOUTS, "REVERSE", "Reverse an eligible driver payout with an idempotent audit reason.", PermissionSensitivity.FINANCIAL, PermissionSensitivity.APPROVAL),

    COMPLIANCE_VIEW(PermissionDomain.COMPLIANCE, "VIEW", "View tenant transport compliance records and issues."),
    COMPLIANCE_CREATE(PermissionDomain.COMPLIANCE, "CREATE", "Create a compliance issue or review record."),
    COMPLIANCE_UPDATE(PermissionDomain.COMPLIANCE, "UPDATE", "Update an eligible compliance issue or review record."),
    COMPLIANCE_APPROVE(PermissionDomain.COMPLIANCE, "APPROVE", "Approve a compliance decision.", PermissionSensitivity.APPROVAL),
    COMPLIANCE_REJECT(PermissionDomain.COMPLIANCE, "REJECT", "Reject a compliance submission.", PermissionSensitivity.APPROVAL),
    COMPLIANCE_CLOSE(PermissionDomain.COMPLIANCE, "CLOSE", "Close a resolved compliance issue."),
    TENANT_TRANSPORT_COMPLIANCE_VIEW(PermissionDomain.COMPLIANCE, "VIEW_TENANT_ATTESTATION", "View the current tenant transport compliance attestation.", PermissionSensitivity.ADMINISTRATIVE),
    TENANT_TRANSPORT_COMPLIANCE_ATTEST(PermissionDomain.COMPLIANCE, "ATTEST_TENANT_COMPLIANCE", "Submit an attestation for the current tenant.", PermissionSensitivity.ADMINISTRATIVE, PermissionSensitivity.APPROVAL),
    PLATFORM_TRANSPORT_COMPLIANCE_VIEW(PermissionDomain.COMPLIANCE, "VIEW_TENANT_ATTESTATION", "View a tenant transport compliance attestation from platform administration.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_TRANSPORT_COMPLIANCE_DECIDE(PermissionDomain.COMPLIANCE, "DECIDE_TENANT_COMPLIANCE", "Record a platform decision on a tenant transport compliance attestation.", PermissionSensitivity.ADMINISTRATIVE, PermissionSensitivity.APPROVAL),

    INCIDENT_VIEW(PermissionDomain.INCIDENTS, "VIEW", "View tenant incident records."),
    INCIDENT_CREATE(PermissionDomain.INCIDENTS, "CREATE", "Create an incident record."),
    INCIDENT_UPDATE(PermissionDomain.INCIDENTS, "UPDATE", "Update an eligible incident record."),
    INCIDENT_ASSIGN(PermissionDomain.INCIDENTS, "ASSIGN", "Assign an incident for follow-up."),
    INCIDENT_CLOSE(PermissionDomain.INCIDENTS, "CLOSE", "Close an incident after required review."),

    NOTIFICATION_VIEW(PermissionDomain.NOTIFICATIONS, "VIEW", "View notifications and delivery status in the permitted scope."),
    NOTIFICATION_SEND(PermissionDomain.NOTIFICATIONS, "SEND", "Send an authorized tenant notification.", PermissionSensitivity.ADMINISTRATIVE),
    NOTIFICATION_TEMPLATE_CREATE(PermissionDomain.NOTIFICATIONS, "CREATE_TEMPLATE", "Create a tenant notification template."),
    NOTIFICATION_TEMPLATE_VIEW(PermissionDomain.NOTIFICATIONS, "VIEW_TEMPLATE", "View notification templates within the current tenant."),
    NOTIFICATION_TEMPLATE_UPDATE(PermissionDomain.NOTIFICATIONS, "UPDATE_TEMPLATE", "Update an eligible tenant notification template."),
    NOTIFICATION_TEMPLATE_DELETE(PermissionDomain.NOTIFICATIONS, "DELETE_TEMPLATE", "Delete an eligible tenant notification template."),
    NOTIFICATION_DELIVERY_HEALTH_VIEW(PermissionDomain.NOTIFICATIONS, "VIEW_DELIVERY_HEALTH", "View platform notification delivery health."),
    NOTIFICATION_DEVICE_REGISTER(PermissionDomain.NOTIFICATIONS, "REGISTER_DEVICE", "Register a push device for the authenticated portal user."),
    NOTIFICATION_DEVICE_REVOKE(PermissionDomain.NOTIFICATIONS, "REVOKE_DEVICE", "Revoke a push device registered to the authenticated portal user."),

    REPORT_VIEW(PermissionDomain.REPORTS, "VIEW", "View reports allowed for the current role and tenant."),
    REPORT_EXPORT(PermissionDomain.REPORTS, "EXPORT", "Export an allowed tenant report.", PermissionSensitivity.PRIVACY),
    REPORT_SCHEDULE(PermissionDomain.REPORTS, "SCHEDULE", "Schedule an allowed tenant report."),

    AUDIT_LOG_VIEW(PermissionDomain.AUDIT_LOGS, "VIEW", "View audit records within the permitted platform or tenant scope.", PermissionSensitivity.ADMINISTRATIVE),
    AUDIT_LOG_EXPORT(PermissionDomain.AUDIT_LOGS, "EXPORT", "Export audit records within the permitted scope.", PermissionSensitivity.ADMINISTRATIVE, PermissionSensitivity.PRIVACY),

    COMPANY_SETTINGS_VIEW(PermissionDomain.COMPANY_SETTINGS, "VIEW", "View company settings for the current tenant."),
    COMPANY_SETTINGS_UPDATE(PermissionDomain.COMPANY_SETTINGS, "UPDATE", "Update company settings for the current tenant.", PermissionSensitivity.ADMINISTRATIVE),

    SUBSCRIPTION_PLAN_VIEW(PermissionDomain.SUBSCRIPTION_MANAGEMENT, "VIEW_PLAN", "View platform subscription plans.", PermissionSensitivity.ADMINISTRATIVE),
    SUBSCRIPTION_PLAN_CREATE(PermissionDomain.SUBSCRIPTION_MANAGEMENT, "CREATE_PLAN", "Create a platform subscription plan.", PermissionSensitivity.ADMINISTRATIVE),
    SUBSCRIPTION_PLAN_UPDATE(PermissionDomain.SUBSCRIPTION_MANAGEMENT, "UPDATE_PLAN", "Update a platform subscription plan.", PermissionSensitivity.ADMINISTRATIVE),
    SUBSCRIPTION_PLAN_ACTIVATE(PermissionDomain.SUBSCRIPTION_MANAGEMENT, "ACTIVATE_PLAN", "Activate a platform subscription plan.", PermissionSensitivity.ADMINISTRATIVE),
    SUBSCRIPTION_PLAN_DEACTIVATE(PermissionDomain.SUBSCRIPTION_MANAGEMENT, "DEACTIVATE_PLAN", "Deactivate a platform subscription plan.", PermissionSensitivity.ADMINISTRATIVE),
    SUBSCRIPTION_PLAN_RETIRE(PermissionDomain.SUBSCRIPTION_MANAGEMENT, "RETIRE_PLAN", "Retire a platform subscription plan from new assignments.", PermissionSensitivity.ADMINISTRATIVE),
    TENANT_SUBSCRIPTION_VIEW(PermissionDomain.SUBSCRIPTION_MANAGEMENT, "VIEW_TENANT_SUBSCRIPTION", "View subscription status for a tenant.", PermissionSensitivity.ADMINISTRATIVE),
    TENANT_SUBSCRIPTION_ACTIVATE(PermissionDomain.SUBSCRIPTION_MANAGEMENT, "ACTIVATE_TENANT_SUBSCRIPTION", "Activate an eligible tenant subscription.", PermissionSensitivity.ADMINISTRATIVE, PermissionSensitivity.APPROVAL),
    TENANT_SUBSCRIPTION_UPDATE(PermissionDomain.SUBSCRIPTION_MANAGEMENT, "UPDATE_TENANT_SUBSCRIPTION", "Update a tenant subscription or plan assignment.", PermissionSensitivity.ADMINISTRATIVE, PermissionSensitivity.APPROVAL),
    TENANT_SUBSCRIPTION_SUSPEND(PermissionDomain.SUBSCRIPTION_MANAGEMENT, "SUSPEND_TENANT_SUBSCRIPTION", "Suspend a tenant subscription.", PermissionSensitivity.ADMINISTRATIVE, PermissionSensitivity.APPROVAL),
    TENANT_SUBSCRIPTION_CANCEL(PermissionDomain.SUBSCRIPTION_MANAGEMENT, "CANCEL_TENANT_SUBSCRIPTION", "Cancel a tenant subscription.", PermissionSensitivity.ADMINISTRATIVE, PermissionSensitivity.APPROVAL),

    SUBSCRIPTION_BILLING_VIEW(PermissionDomain.SUBSCRIPTION_BILLING, "VIEW", "View subscription billing accounts and status.", PermissionSensitivity.FINANCIAL),
    SUBSCRIPTION_BILLING_ACCOUNT_UPDATE(PermissionDomain.SUBSCRIPTION_BILLING, "UPDATE_ACCOUNT", "Configure a platform-managed subscription billing account.", PermissionSensitivity.FINANCIAL, PermissionSensitivity.ADMINISTRATIVE),
    SUBSCRIPTION_BILLING_INVOICE_VIEW(PermissionDomain.SUBSCRIPTION_BILLING, "VIEW_INVOICE", "View an eligible subscription invoice.", PermissionSensitivity.FINANCIAL),
    SUBSCRIPTION_BILLING_INVOICE_GENERATE(PermissionDomain.SUBSCRIPTION_BILLING, "GENERATE_INVOICE", "Generate a platform-managed subscription invoice.", PermissionSensitivity.FINANCIAL),
    SUBSCRIPTION_BILLING_PAYMENT_RECORD(PermissionDomain.SUBSCRIPTION_BILLING, "RECORD_PAYMENT", "Record payment against a platform-managed subscription invoice.", PermissionSensitivity.FINANCIAL),
    SUBSCRIPTION_BILLING_COLLECTION_RECORD(PermissionDomain.SUBSCRIPTION_BILLING, "RECORD_COLLECTION", "Record collection against a platform-managed subscription invoice.", PermissionSensitivity.FINANCIAL),
    SUBSCRIPTION_BILLING_RECONCILE(PermissionDomain.SUBSCRIPTION_BILLING, "RECONCILE", "Reconcile a platform-managed subscription invoice.", PermissionSensitivity.FINANCIAL),
    SUBSCRIPTION_BILLING_INVOICE_ADJUST(PermissionDomain.SUBSCRIPTION_BILLING, "ADJUST_INVOICE", "Apply an authorized adjustment to a subscription invoice.", PermissionSensitivity.FINANCIAL, PermissionSensitivity.APPROVAL),

    FEATURE_FLAG_VIEW(PermissionDomain.FEATURE_FLAGS, "VIEW", "View platform feature flags and tenant overrides.", PermissionSensitivity.ADMINISTRATIVE),
    FEATURE_FLAG_CREATE(PermissionDomain.FEATURE_FLAGS, "CREATE", "Create a platform feature flag.", PermissionSensitivity.ADMINISTRATIVE),
    FEATURE_FLAG_UPDATE(PermissionDomain.FEATURE_FLAGS, "UPDATE", "Update a platform feature flag definition.", PermissionSensitivity.ADMINISTRATIVE),
    FEATURE_FLAG_ACTIVATE(PermissionDomain.FEATURE_FLAGS, "ACTIVATE", "Activate a platform feature flag.", PermissionSensitivity.ADMINISTRATIVE),
    FEATURE_FLAG_DEACTIVATE(PermissionDomain.FEATURE_FLAGS, "DEACTIVATE", "Deactivate a platform feature flag.", PermissionSensitivity.ADMINISTRATIVE),
    FEATURE_FLAG_SET_TENANT_OVERRIDE(PermissionDomain.FEATURE_FLAGS, "SET_TENANT_OVERRIDE", "Set an explicit feature override for one tenant.", PermissionSensitivity.ADMINISTRATIVE),

    PLATFORM_LEGAL_DOCUMENT_VIEW(PermissionDomain.LEGAL_DOCUMENTS, "VIEW", "View current and draft platform legal documents.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_LEGAL_DOCUMENT_UPDATE(PermissionDomain.LEGAL_DOCUMENTS, "UPDATE_DRAFT", "Save draft content for a platform legal document.", PermissionSensitivity.ADMINISTRATIVE),
    PLATFORM_LEGAL_DOCUMENT_PUBLISH(PermissionDomain.LEGAL_DOCUMENTS, "PUBLISH", "Publish a platform legal document version for users.", PermissionSensitivity.ADMINISTRATIVE, PermissionSensitivity.APPROVAL),

    PRIVACY_RETENTION_VIEW(PermissionDomain.PRIVACY_RETENTION, "VIEW", "View retention and privacy request records.", PermissionSensitivity.PRIVACY),
    PRIVACY_RETENTION_CANDIDATE_VIEW(PermissionDomain.PRIVACY_RETENTION, "VIEW_REVIEW_CANDIDATES", "View tenant records proposed for retention review.", PermissionSensitivity.PRIVACY),
    PRIVACY_RETENTION_REVIEW(PermissionDomain.PRIVACY_RETENTION, "REVIEW", "Record a tenant retention review decision.", PermissionSensitivity.PRIVACY, PermissionSensitivity.APPROVAL),
    PRIVACY_RETENTION_POLICY_UPDATE(PermissionDomain.PRIVACY_RETENTION, "UPDATE_POLICY", "Update an approved privacy retention policy.", PermissionSensitivity.PRIVACY, PermissionSensitivity.ADMINISTRATIVE),

    DRIVER_PORTAL_ASSIGNMENT_VIEW(PermissionDomain.DRIVER_PORTAL, "VIEW_ASSIGNMENTS", "View only the authenticated driver's assignments."),
    DRIVER_PORTAL_VEHICLE_VIEW(PermissionDomain.DRIVER_PORTAL, "VIEW_ASSIGNED_VEHICLE", "View vehicle details assigned to the authenticated driver."),
    DRIVER_PORTAL_COMPLIANCE_VIEW(PermissionDomain.DRIVER_PORTAL, "VIEW_COMPLIANCE", "View compliance status for the authenticated driver."),
    DRIVER_PORTAL_RIDE_STATUS_UPDATE(PermissionDomain.DRIVER_PORTAL, "UPDATE_RIDE_STATUS", "Submit an allowed status transition for the authenticated driver's ride."),
    DRIVER_PORTAL_EVIDENCE_SUBMIT(PermissionDomain.DRIVER_PORTAL, "SUBMIT_EVIDENCE", "Submit evidence for the authenticated driver's ride."),
    DRIVER_PORTAL_PROFILE_UPDATE(PermissionDomain.DRIVER_PORTAL, "UPDATE_PROFILE", "Update the authenticated driver's permitted profile fields."),

    RIDER_PORTAL_TRIP_VIEW(PermissionDomain.RIDER_GUARDIAN_PORTAL, "VIEW_OWN_TRIPS", "View only the authenticated rider's trips."),
    RIDER_PORTAL_ARRIVAL_CONFIRM(PermissionDomain.RIDER_GUARDIAN_PORTAL, "CONFIRM_OWN_ARRIVAL", "Confirm arrival for a trip belonging to the authenticated rider."),
    RIDER_PORTAL_BOOKING_CREATE(PermissionDomain.RIDER_GUARDIAN_PORTAL, "CREATE_OWN_BOOKING", "Request a ride for the authenticated rider."),
    RIDER_PORTAL_BOOKING_CANCEL(PermissionDomain.RIDER_GUARDIAN_PORTAL, "CANCEL_OWN_BOOKING", "Cancel an eligible ride belonging to the authenticated rider."),
    RIDER_PORTAL_PROFILE_UPDATE(PermissionDomain.RIDER_GUARDIAN_PORTAL, "UPDATE_OWN_PROFILE", "Update the authenticated rider's permitted profile fields."),
    RIDER_PORTAL_SAVED_LOCATION_MANAGE(PermissionDomain.RIDER_GUARDIAN_PORTAL, "MANAGE_OWN_SAVED_LOCATIONS", "Manage saved locations belonging to the authenticated rider.", PermissionSensitivity.PRIVACY),
    RIDER_PORTAL_BILLING_VIEW(PermissionDomain.RIDER_GUARDIAN_PORTAL, "VIEW_OWN_BILLING", "View invoices and payments belonging to the authenticated rider.", PermissionSensitivity.FINANCIAL, PermissionSensitivity.PRIVACY),
    GUARDIAN_PORTAL_LINKED_RIDER_VIEW(PermissionDomain.RIDER_GUARDIAN_PORTAL, "VIEW_LINKED_RIDERS", "View riders linked to the authenticated guardian.", PermissionSensitivity.PRIVACY),
    GUARDIAN_PORTAL_TRIP_VIEW(PermissionDomain.RIDER_GUARDIAN_PORTAL, "VIEW_LINKED_TRIPS", "View trips only for riders linked to the authenticated guardian."),
    GUARDIAN_PORTAL_ARRIVAL_CONFIRM(PermissionDomain.RIDER_GUARDIAN_PORTAL, "CONFIRM_LINKED_ARRIVAL", "Confirm arrival for a trip belonging to a rider linked to the authenticated guardian."),
    GUARDIAN_PORTAL_BOOKING_CREATE(PermissionDomain.RIDER_GUARDIAN_PORTAL, "CREATE_LINKED_BOOKING", "Request a ride for a rider linked to the authenticated guardian."),
    GUARDIAN_PORTAL_PROFILE_UPDATE(PermissionDomain.RIDER_GUARDIAN_PORTAL, "UPDATE_OWN_PROFILE", "Update the authenticated guardian's permitted profile fields."),
    GUARDIAN_PORTAL_BILLING_VIEW(PermissionDomain.RIDER_GUARDIAN_PORTAL, "VIEW_LINKED_BILLING", "View invoices and payments for riders linked to the authenticated guardian.", PermissionSensitivity.FINANCIAL, PermissionSensitivity.PRIVACY),

    ORGANIZATION_PORTAL_TRIP_VIEW(PermissionDomain.ORGANIZATION_PORTAL, "VIEW_TRIPS", "View trips authorized for the authenticated organization."),
    ORGANIZATION_PORTAL_PROFILE_UPDATE(PermissionDomain.ORGANIZATION_PORTAL, "UPDATE_PROFILE", "Update permitted profile details for the authenticated organization."),
    ORGANIZATION_PORTAL_CONTRACT_VIEW(PermissionDomain.ORGANIZATION_PORTAL, "VIEW_CONTRACTS", "View contracts belonging to the authenticated organization."),
    ORGANIZATION_PORTAL_INVOICE_VIEW(PermissionDomain.ORGANIZATION_PORTAL, "VIEW_INVOICES", "View invoices belonging to the authenticated organization.", PermissionSensitivity.FINANCIAL),
    ORGANIZATION_PORTAL_PAYMENT_VIEW(PermissionDomain.ORGANIZATION_PORTAL, "VIEW_PAYMENTS", "View payments belonging to the authenticated organization.", PermissionSensitivity.FINANCIAL);

    private final PermissionDomain domain;
    private final String operation;
    private final String description;
    private final Set<PermissionSensitivity> sensitivities;

    TransportPermission(PermissionDomain domain, String operation, String description,
            PermissionSensitivity... sensitivities) {
        this.domain = domain;
        this.operation = operation;
        this.description = description;
        this.sensitivities = Set.of(sensitivities);
    }

    public PermissionDomain domain() {
        return domain;
    }

    public String operation() {
        return operation;
    }

    public String description() {
        return description;
    }

    public Set<PermissionSensitivity> sensitivities() {
        return sensitivities;
    }

    public boolean sensitive() {
        return !sensitivities.isEmpty();
    }
}
