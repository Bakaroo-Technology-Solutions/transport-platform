package com.transportplatform.tms.common.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.transportplatform.tms.features.billing.api.InvoiceManagementController;
import com.transportplatform.tms.features.compliance.api.ComplianceManagementController;
import com.transportplatform.tms.features.dispatch.api.DispatchManagementController;
import com.transportplatform.tms.features.driver.api.DriverManagementController;
import com.transportplatform.tms.features.incident.api.IncidentManagementController;
import com.transportplatform.tms.features.organization.api.ContractManagementController;
import com.transportplatform.tms.features.organization.api.OrganizationContactController;
import com.transportplatform.tms.features.organization.api.OrganizationManagementController;
import com.transportplatform.tms.features.organization.api.ServiceAreaManagementController;
import com.transportplatform.tms.features.ride.api.RideManagementController;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import com.transportplatform.tms.features.vehicle.api.VehicleManagementController;
import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;

class CompanyRoleAuthorizationContractTest {

    private static final Pattern PERMISSION_AUTHORITY_PATTERN =
            Pattern.compile("'PERMISSION_([A-Z0-9_]+)'");
    private static final List<Class<?>> BUSINESS_CONTROLLERS = List.of(
            InvoiceManagementController.class,
            ComplianceManagementController.class,
            DispatchManagementController.class,
            DriverManagementController.class,
            IncidentManagementController.class,
            OrganizationManagementController.class,
            OrganizationContactController.class,
            ContractManagementController.class,
            ServiceAreaManagementController.class,
            RideManagementController.class,
            VehicleManagementController.class);

    @Test
    void businessEndpointsRequireCataloguedPermissionAuthoritiesNotStaffRoles() {
        Set<String> catalog = Arrays.stream(TransportPermission.values())
                .map(Enum::name)
                .collect(Collectors.toSet());

        for (Class<?> controllerType : BUSINESS_CONTROLLERS) {
            Method[] endpointMethods = Arrays.stream(controllerType.getDeclaredMethods())
                    .filter(method -> method.isAnnotationPresent(PreAuthorize.class))
                    .toArray(Method[]::new);

            assertThat(endpointMethods)
                    .as("permission-protected methods on %s", controllerType.getSimpleName())
                    .isNotEmpty();
            assertThat(endpointMethods).allSatisfy(method -> {
                String expression = method.getAnnotation(PreAuthorize.class).value();
                assertThat(expression.contains("hasAuthority(") || expression.contains("hasAnyAuthority("))
                        .as("permission authorization for %s.%s", controllerType.getSimpleName(), method.getName())
                        .isTrue();
                assertThat(expression)
                        .as("authorization for %s.%s", controllerType.getSimpleName(), method.getName())
                        .doesNotContain("hasRole(", "hasAnyRole(", "ROLE_");

                Matcher matcher = PERMISSION_AUTHORITY_PATTERN.matcher(expression);
                Set<String> authorities = new java.util.LinkedHashSet<>();
                while (matcher.find()) {
                    authorities.add(matcher.group(1));
                }
                assertThat(authorities)
                        .as("permission authorities for %s.%s", controllerType.getSimpleName(), method.getName())
                        .isNotEmpty()
                        .isSubsetOf(catalog);
            });
        }
    }
}
