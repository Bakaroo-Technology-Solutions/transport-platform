package com.transportplatform.tms.features.role.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.features.auth.domain.AppUserRepository;
import com.transportplatform.tms.features.auth.domain.RoleName;
import com.transportplatform.tms.features.role.api.response.PermissionCatalogItemResponse;
import com.transportplatform.tms.features.role.api.response.RoleCatalogItemResponse;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import com.transportplatform.tms.features.role.domain.PermissionDomain;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class RoleCatalogServiceTest {

    @Mock
    private AppUserRepository appUserRepository;

    @Mock
    private TransactionalStaffAuthorizationService authorizationService;

    private RoleCatalogService service;

    @BeforeEach
    void setUp() {
        service = new RoleCatalogService(appUserRepository, authorizationService);
    }

    @Test
    void platformRoleCatalogUsesExplicitTemplatesAndKeepsViewerUnassignable() {
        when(authorizationService.requirePermission(TransportPermission.ROLE_VIEW))
                .thenReturn(user(null));
        when(appUserRepository.countByRole(any(RoleName.class))).thenReturn(0L);

        List<RoleCatalogItemResponse> roles = service.getPlatformRoleCatalog();
        RoleCatalogItemResponse viewer = roles.stream()
                .filter(role -> role.name().equals(RoleName.ROLE_VIEWER.name()))
                .findFirst()
                .orElseThrow();
        RoleCatalogItemResponse dispatcher = roles.stream()
                .filter(role -> role.name().equals(RoleName.ROLE_DISPATCHER.name()))
                .findFirst()
                .orElseThrow();

        assertThat(roles).hasSize(RoleName.values().length);
        assertThat(viewer.assignable()).isFalse();
        assertThat(viewer.permissions()).isEmpty();
        assertThat(dispatcher.permissions()).contains("DISPATCH_ASSIGN").doesNotContain("PAYMENT_VOID");
    }

    @Test
    void companyCatalogDoesNotExposePlatformRoleAndIncludesTenantPermissionDescriptions() {
        when(authorizationService.requirePermission(TransportPermission.ROLE_VIEW))
                .thenReturn(user("tenant-a"));
        when(appUserRepository.countByRoleAndTenantScope(any(RoleName.class), any())).thenReturn(0L);

        List<RoleCatalogItemResponse> roles = service.getCompanyRoleCatalog();
        List<PermissionCatalogItemResponse> permissions = service.getCompanyPermissionCatalog();

        assertThat(roles).extracting(RoleCatalogItemResponse::name)
                .doesNotContain(RoleName.ROLE_PLATFORM_ADMIN.name());
        assertThat(roles.stream().filter(role -> role.name().equals(RoleName.ROLE_VIEWER.name()))
                .findFirst().orElseThrow().assignable()).isFalse();
        long tenantPermissionCount = java.util.Arrays.stream(TransportPermission.values())
                .filter(permission -> !Set.of(
                        PermissionDomain.PLATFORM_ADMINISTRATION,
                        PermissionDomain.COMPANY_APPLICATIONS,
                        PermissionDomain.SUBSCRIPTION_MANAGEMENT,
                        PermissionDomain.FEATURE_FLAGS,
                        PermissionDomain.DRIVER_PORTAL,
                        PermissionDomain.RIDER_GUARDIAN_PORTAL,
                        PermissionDomain.ORGANIZATION_PORTAL).contains(permission.domain()))
                .filter(permission -> !permission.name().equals("NOTIFICATION_DELIVERY_HEALTH_VIEW"))
                .count();
        assertThat(permissions).hasSize((int) tenantPermissionCount);
        assertThat(permissions).anySatisfy(permission -> {
            assertThat(permission.name()).isEqualTo("PAYMENT_VOID");
            assertThat(permission.domain()).isEqualTo("Payments");
            assertThat(permission.operation()).isEqualTo("VOID");
            assertThat(permission.description()).isNotBlank();
            assertThat(permission.sensitivities()).contains("FINANCIAL", "APPROVAL");
        });
    }

    private AuthenticatedUser user(String tenantId) {
        return new AuthenticatedUser(
                1L,
                tenantId,
                "admin@example.test",
                "Test",
                "Admin",
                "",
                true,
                true,
                false,
                List.of());
    }
}
