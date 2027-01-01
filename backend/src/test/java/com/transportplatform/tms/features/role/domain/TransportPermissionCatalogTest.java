package com.transportplatform.tms.features.role.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.transportplatform.tms.features.driver.api.DriverDocumentController;
import com.transportplatform.tms.features.companydashboard.api.CompanyDashboardController;
import com.transportplatform.tms.features.compliance.api.ComplianceManagementController;
import com.transportplatform.tms.features.compliance.api.TenantTransportComplianceController;
import com.transportplatform.tms.features.dispatch.api.DispatchManagementController;
import com.transportplatform.tms.features.driver.api.DriverManagementController;
import com.transportplatform.tms.features.incident.api.IncidentManagementController;
import com.transportplatform.tms.features.organization.api.ContractManagementController;
import com.transportplatform.tms.features.organization.api.OrganizationContactController;
import com.transportplatform.tms.features.organization.api.OrganizationManagementController;
import com.transportplatform.tms.features.organization.api.ServiceAreaManagementController;
import com.transportplatform.tms.features.ride.api.RecurringRideScheduleController;
import com.transportplatform.tms.features.ride.api.RideManagementController;
import com.transportplatform.tms.features.rider.api.GuardianManagementController;
import com.transportplatform.tms.features.rider.api.RiderGuardianController;
import com.transportplatform.tms.features.rider.api.RiderManagementController;
import com.transportplatform.tms.features.route.api.RouteManagementController;
import com.transportplatform.tms.features.companyapplication.api.CompanyApplicationController;
import com.transportplatform.tms.features.legal.api.PlatformLegalDocumentController;
import com.transportplatform.tms.features.notification.api.NotificationTemplateManagementController;
import com.transportplatform.tms.features.saas.api.PlatformFeatureFlagController;
import com.transportplatform.tms.features.user.api.UserManagementController;
import com.transportplatform.tms.features.vehicle.api.VehicleDocumentController;
import com.transportplatform.tms.features.vehicle.api.VehicleManagementController;
import com.transportplatform.tms.features.auth.domain.RoleName;
import java.util.Arrays;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;

class TransportPermissionCatalogTest {

    @Test
    void everyBusinessDomainHasDocumentedPermissions() {
        Set<PermissionDomain> cataloguedDomains = Arrays.stream(TransportPermission.values())
                .map(TransportPermission::domain)
                .collect(Collectors.toSet());

        assertThat(cataloguedDomains).containsExactlyInAnyOrder(PermissionDomain.values());
        assertThat(TransportPermission.values())
                .allSatisfy(permission -> {
                    assertThat(permission.operation()).isNotBlank();
                    assertThat(permission.description()).isNotBlank();
                    assertThat(permission.name()).doesNotContain("*");
                });
    }

    @Test
    void eachExistingRoleHasAnExplicitSystemTemplate() {
        assertThat(Arrays.stream(RoleName.values())
                .map(SystemRoleTemplate::forRole)
                .map(SystemRoleTemplate::role))
                .containsExactlyInAnyOrder(RoleName.values());
    }

    @Test
    void viewerTemplateRemainsUnassignableAndEmpty() {
        SystemRoleTemplate viewer = SystemRoleTemplate.forRole(RoleName.ROLE_VIEWER);

        assertThat(viewer.assignable()).isFalse();
        assertThat(viewer.permissions()).isEmpty();
    }

    @Test
    void templatesAreExplicitAndDoNotUseAdministratorFallbacks() {
        SystemRoleTemplate platformAdmin = SystemRoleTemplate.forRole(RoleName.ROLE_PLATFORM_ADMIN);
        SystemRoleTemplate dispatcher = SystemRoleTemplate.forRole(RoleName.ROLE_DISPATCHER);
        SystemRoleTemplate billingAdmin = SystemRoleTemplate.forRole(RoleName.ROLE_BILLING_ADMIN);
        SystemRoleTemplate driver = SystemRoleTemplate.forRole(RoleName.ROLE_DRIVER);

        assertThat(platformAdmin.permissions())
                .contains(TransportPermission.PLATFORM_TENANT_VIEW, TransportPermission.FEATURE_FLAG_UPDATE)
                .doesNotContain(TransportPermission.RIDE_VIEW, TransportPermission.USER_VIEW);
        assertThat(dispatcher.permissions())
                .contains(TransportPermission.DISPATCH_BOARD_VIEW, TransportPermission.RIDE_ASSIGN)
                .doesNotContain(TransportPermission.PAYMENT_VOID, TransportPermission.ROLE_ASSIGN);
        assertThat(billingAdmin.permissions())
                .contains(TransportPermission.INVOICE_VIEW, TransportPermission.PAYMENT_VOID)
                .doesNotContain(TransportPermission.DISPATCH_ASSIGN);
        assertThat(driver.permissions())
                .contains(TransportPermission.DRIVER_PORTAL_RIDE_STATUS_UPDATE, TransportPermission.DRIVER_EARNINGS_VIEW_OWN)
                .doesNotContain(TransportPermission.DRIVER_VIEW, TransportPermission.DRIVER_EARNINGS_VIEW);
        assertThat(platformAdmin.permissions())
                .contains(TransportPermission.ROLE_REVOKE, TransportPermission.ROLE_APPROVE_ASSIGNMENT);
        assertThat(SystemRoleTemplate.forRole(RoleName.ROLE_TENANT_ADMIN).permissions())
                .contains(TransportPermission.ROLE_REVOKE, TransportPermission.ROLE_APPROVE_ASSIGNMENT);
        assertThat(SystemRoleTemplate.values())
                .filteredOn(template -> !Set.of(RoleName.ROLE_PLATFORM_ADMIN, RoleName.ROLE_TENANT_ADMIN)
                        .contains(template.role()))
                .noneMatch(template -> template.permissions().contains(TransportPermission.ROLE_APPROVE_ASSIGNMENT));
    }

    @Test
    void permissionGrantsAreImmutable() {
        assertThatThrownBy(() -> SystemRoleTemplate.forRole(RoleName.ROLE_DRIVER)
                .permissions().add(TransportPermission.DRIVER_VIEW))
                .isInstanceOf(UnsupportedOperationException.class);
    }

    @Test
    void sensitiveFinancialAndAdministrativeActionsAreTagged() {
        assertThat(TransportPermission.PAYMENT_VOID.sensitivities())
                .contains(PermissionSensitivity.FINANCIAL, PermissionSensitivity.APPROVAL);
        assertThat(TransportPermission.USER_ASSIGN_ROLE.sensitivities())
                .contains(PermissionSensitivity.ADMINISTRATIVE);
        assertThat(TransportPermission.PRIVACY_RETENTION_REVIEW.sensitivities())
                .contains(PermissionSensitivity.PRIVACY, PermissionSensitivity.APPROVAL);
    }

    @Test
    void documentOperationPermissionsPreserveOnlyTheLegacyStaffGrants() {
        Set<TransportPermission> driverDocumentPermissions = EnumSet.of(
                TransportPermission.DRIVER_DOCUMENT_CREATE,
                TransportPermission.DRIVER_DOCUMENT_UPLOAD,
                TransportPermission.DRIVER_DOCUMENT_UPDATE,
                TransportPermission.DRIVER_DOCUMENT_ACTIVATE,
                TransportPermission.DRIVER_DOCUMENT_ARCHIVE);
        Set<TransportPermission> vehicleDocumentPermissions = EnumSet.of(
                TransportPermission.VEHICLE_DOCUMENT_CREATE,
                TransportPermission.VEHICLE_DOCUMENT_UPLOAD,
                TransportPermission.VEHICLE_DOCUMENT_UPDATE,
                TransportPermission.VEHICLE_DOCUMENT_ACTIVATE,
                TransportPermission.VEHICLE_DOCUMENT_ARCHIVE);
        Set<TransportPermission> allDocumentPermissions = EnumSet.copyOf(driverDocumentPermissions);
        allDocumentPermissions.addAll(vehicleDocumentPermissions);
        Set<RoleName> allowedRoles = Set.of(
                RoleName.ROLE_TENANT_ADMIN,
                RoleName.ROLE_DISPATCHER,
                RoleName.ROLE_COMPLIANCE_ADMIN);

        for (SystemRoleTemplate template : SystemRoleTemplate.values()) {
            if (allowedRoles.contains(template.role())) {
                assertThat(template.permissions()).containsAll(allDocumentPermissions);
            } else {
                assertThat(template.permissions().stream()
                        .filter(allDocumentPermissions::contains)
                        .toList()).isEmpty();
            }
        }
    }

    @Test
    void newlyCataloguedOperationsAreGrantedOnlyToTheirLegacyRoleTemplates() {
        Map<TransportPermission, Set<RoleName>> legacyGrants = Map.ofEntries(
                Map.entry(TransportPermission.PLATFORM_LEGAL_DOCUMENT_VIEW, Set.of(RoleName.ROLE_PLATFORM_ADMIN)),
                Map.entry(TransportPermission.PLATFORM_LEGAL_DOCUMENT_UPDATE, Set.of(RoleName.ROLE_PLATFORM_ADMIN)),
                Map.entry(TransportPermission.PLATFORM_LEGAL_DOCUMENT_PUBLISH, Set.of(RoleName.ROLE_PLATFORM_ADMIN)),
                Map.entry(TransportPermission.COMPANY_APPLICATION_REVIEW, Set.of(RoleName.ROLE_PLATFORM_ADMIN)),
                Map.entry(TransportPermission.COMPANY_APPLICATION_APPROVE, Set.of(RoleName.ROLE_PLATFORM_ADMIN)),
                Map.entry(TransportPermission.COMPANY_APPLICATION_REJECT, Set.of(RoleName.ROLE_PLATFORM_ADMIN)),
                Map.entry(TransportPermission.FEATURE_FLAG_DEACTIVATE, Set.of(RoleName.ROLE_PLATFORM_ADMIN)),
                Map.entry(TransportPermission.PLATFORM_USER_RESET_PASSWORD, Set.of(RoleName.ROLE_PLATFORM_ADMIN)),
                Map.entry(TransportPermission.PLATFORM_USER_DEACTIVATE, Set.of(RoleName.ROLE_PLATFORM_ADMIN)),
                Map.entry(TransportPermission.NOTIFICATION_TEMPLATE_VIEW, Set.of(RoleName.ROLE_TENANT_ADMIN)),
                Map.entry(TransportPermission.USER_RESET_PASSWORD, Set.of(RoleName.ROLE_TENANT_ADMIN)),
                Map.entry(TransportPermission.USER_DEACTIVATE, Set.of(RoleName.ROLE_TENANT_ADMIN)));

        legacyGrants.forEach((permission, allowedRoles) -> {
            for (SystemRoleTemplate template : SystemRoleTemplate.values()) {
                assertThat(template.permissions().contains(permission))
                        .as("%s grant for %s", permission, template.role())
                        .isEqualTo(allowedRoles.contains(template.role()));
            }
        });
    }

    @Test
    void newlyEnabledEndpointsRequireOperationPermissionsAndPreservePlatformBoundary() {
        assertPermission(PlatformLegalDocumentController.class, "documents",
                TransportPermission.PLATFORM_LEGAL_DOCUMENT_VIEW, true);
        assertPermission(PlatformLegalDocumentController.class, "saveDraft",
                TransportPermission.PLATFORM_LEGAL_DOCUMENT_UPDATE, true);
        assertPermission(PlatformLegalDocumentController.class, "publish",
                TransportPermission.PLATFORM_LEGAL_DOCUMENT_PUBLISH, true);
        assertPermission(CompanyApplicationController.class, "moveToUnderReview",
                TransportPermission.COMPANY_APPLICATION_REVIEW, true);
        assertPermission(CompanyApplicationController.class, "approve",
                TransportPermission.COMPANY_APPLICATION_APPROVE, true);
        assertPermission(CompanyApplicationController.class, "reject",
                TransportPermission.COMPANY_APPLICATION_REJECT, true);
        assertPermission(PlatformFeatureFlagController.class, "deactivate",
                TransportPermission.FEATURE_FLAG_DEACTIVATE, true);
        assertPermission(NotificationTemplateManagementController.class, "searchCompanyTemplates",
                TransportPermission.NOTIFICATION_TEMPLATE_VIEW, false);
        assertPermission(NotificationTemplateManagementController.class, "getCompanyTemplate",
                TransportPermission.NOTIFICATION_TEMPLATE_VIEW, false);
        assertPermission(UserManagementController.class, "resetPlatformUserPassword",
                TransportPermission.PLATFORM_USER_RESET_PASSWORD, true);
        assertPermission(UserManagementController.class, "deactivatePlatformUser",
                TransportPermission.PLATFORM_USER_DEACTIVATE, true);
        assertPermission(UserManagementController.class, "resetCompanyUserPassword",
                TransportPermission.USER_RESET_PASSWORD, false);
        assertPermission(UserManagementController.class, "deactivateCompanyUser",
                TransportPermission.USER_DEACTIVATE, false);
    }

    @Test
    void driverAndVehicleDocumentEndpointsRequireTheirSpecificOperationPermissions() {
        assertPermission(DriverDocumentController.class, "createCompanyDriverDocument",
                TransportPermission.DRIVER_DOCUMENT_CREATE);
        assertPermission(DriverDocumentController.class, "uploadCompanyDriverDocument",
                TransportPermission.DRIVER_DOCUMENT_UPLOAD);
        assertPermission(DriverDocumentController.class, "updateCompanyDriverDocument",
                TransportPermission.DRIVER_DOCUMENT_UPDATE);
        assertPermission(DriverDocumentController.class, "activateCompanyDriverDocument",
                TransportPermission.DRIVER_DOCUMENT_ACTIVATE);
        assertPermission(DriverDocumentController.class, "archiveCompanyDriverDocument",
                TransportPermission.DRIVER_DOCUMENT_ARCHIVE);
        assertPermission(VehicleDocumentController.class, "createCompanyVehicleDocument",
                TransportPermission.VEHICLE_DOCUMENT_CREATE);
        assertPermission(VehicleDocumentController.class, "upload",
                TransportPermission.VEHICLE_DOCUMENT_UPLOAD);
        assertPermission(VehicleDocumentController.class, "updateCompanyVehicleDocument",
                TransportPermission.VEHICLE_DOCUMENT_UPDATE);
        assertPermission(VehicleDocumentController.class, "activateCompanyVehicleDocument",
                TransportPermission.VEHICLE_DOCUMENT_ACTIVATE);
        assertPermission(VehicleDocumentController.class, "archiveCompanyVehicleDocument",
                TransportPermission.VEHICLE_DOCUMENT_ARCHIVE);
    }

    @Test
    void operationalPermissionExpressionsUseJwtPermissionAuthorities() {
        List<Class<?>> controllers = List.of(
                CompanyDashboardController.class,
                ComplianceManagementController.class,
                TenantTransportComplianceController.class,
                DispatchManagementController.class,
                DriverDocumentController.class,
                DriverManagementController.class,
                IncidentManagementController.class,
                ContractManagementController.class,
                OrganizationContactController.class,
                OrganizationManagementController.class,
                ServiceAreaManagementController.class,
                RecurringRideScheduleController.class,
                RideManagementController.class,
                GuardianManagementController.class,
                RiderGuardianController.class,
                RiderManagementController.class,
                RouteManagementController.class,
                VehicleDocumentController.class,
                VehicleManagementController.class);
        Pattern authorityChecks = Pattern.compile("has(?:Any)?Authority\\(([^)]*)\\)");
        Pattern authorityNames = Pattern.compile("'([^']+)'");
        List<String> authorities = new ArrayList<>();

        for (Class<?> controller : controllers) {
            PreAuthorize classAuthorization = controller.getAnnotation(PreAuthorize.class);
            if (classAuthorization != null) {
                collectAuthorities(classAuthorization.value(), authorityChecks, authorityNames, authorities);
            }
            Arrays.stream(controller.getDeclaredMethods())
                    .map(method -> method.getAnnotation(PreAuthorize.class))
                    .filter(java.util.Objects::nonNull)
                    .forEach(authorization -> collectAuthorities(
                            authorization.value(), authorityChecks, authorityNames, authorities));
        }

        assertThat(authorities).isNotEmpty().allSatisfy(authority ->
                assertThat(authority).startsWith("PERMISSION_"));
    }

    private void assertPermission(Class<?> controller, String methodName, TransportPermission permission) {
        var method = Arrays.stream(controller.getDeclaredMethods())
                .filter(candidate -> candidate.getName().equals(methodName))
                .findFirst()
                .orElseThrow();

        assertThat(method.getAnnotation(PreAuthorize.class).value())
                .isEqualTo("hasAuthority('PERMISSION_" + permission.name() + "')");
    }

    private void assertPermission(Class<?> controller, String methodName, TransportPermission permission,
            boolean platformOnly) {
        var method = Arrays.stream(controller.getDeclaredMethods())
                .filter(candidate -> candidate.getName().equals(methodName))
                .findFirst()
                .orElseThrow();
        String expression = "hasAuthority('PERMISSION_" + permission.name() + "')";
        if (platformOnly) expression += " and authentication.principal.tenantId() == null";

        assertThat(method.getAnnotation(PreAuthorize.class).value()).isEqualTo(expression);
    }

    private void collectAuthorities(String expression, Pattern authorityChecks, Pattern authorityNames,
            List<String> authorities) {
        Matcher checks = authorityChecks.matcher(expression);
        while (checks.find()) {
            Matcher names = authorityNames.matcher(checks.group(1));
            boolean foundAuthority = false;
            while (names.find()) {
                authorities.add(names.group(1));
                foundAuthority = true;
            }
            if (!foundAuthority) {
                throw new AssertionError("An authority check must name at least one authority.");
            }
        }
    }
}
