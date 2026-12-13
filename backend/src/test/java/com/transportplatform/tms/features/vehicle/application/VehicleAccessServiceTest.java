package com.transportplatform.tms.features.vehicle.application;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.auth.domain.RoleName;
import com.transportplatform.tms.features.vehicle.domain.VehicleRepository;

@ExtendWith(MockitoExtension.class)
class VehicleAccessServiceTest {

    @Mock
    private CurrentAuthenticatedUserService currentAuthenticatedUserService;

    @Mock
    private VehicleRepository vehicleRepository;

    @Test
    void findVehicleForCompanyScopeRejectsCrossTenantResourceId() {
        VehicleAccessService service = new VehicleAccessService(currentAuthenticatedUserService, vehicleRepository);
        when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(companyAdmin("tenant-a"));
        when(vehicleRepository.findByIdAndTenantId(88L, "tenant-a")).thenReturn(Optional.empty());

        ApiException exception = assertThrows(ApiException.class, () -> service.findVehicleForCompanyScope(88L));

        assertEquals("RESOURCE_NOT_FOUND", exception.getErrorCode().name());
        verify(vehicleRepository).findByIdAndTenantId(88L, "tenant-a");
    }

    @Test
    void requireCompanyTenantIdAcceptsDispatcherRole() {
        VehicleAccessService service = new VehicleAccessService(currentAuthenticatedUserService, vehicleRepository);
        when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(dispatcher("tenant-a"));

        assertEquals("tenant-a", service.requireCompanyTenantId());
    }

    @Test
    void requireCompanyTenantIdAcceptsComplianceRole() {
        VehicleAccessService service = new VehicleAccessService(currentAuthenticatedUserService, vehicleRepository);
        when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(complianceAdmin("tenant-a"));

        assertEquals("tenant-a", service.requireCompanyTenantId());
    }

    @Test
    void requireCompanyTenantIdRejectsUnsupportedRole() {
        VehicleAccessService service = new VehicleAccessService(currentAuthenticatedUserService, vehicleRepository);
        when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(guardian("tenant-a"));

        ApiException exception = assertThrows(ApiException.class, service::requireCompanyTenantId);

        assertEquals("FORBIDDEN", exception.getErrorCode().name());
    }

    private AuthenticatedUser companyAdmin(String tenantId) {
        return new AuthenticatedUser(
                1L,
                tenantId,
                "admin@example.com",
                "Admin",
                "User",
                "secret",
                true,
                true,
                false,
                List.of(new SimpleGrantedAuthority(RoleName.ROLE_TENANT_ADMIN.name())));
    }

    private AuthenticatedUser dispatcher(String tenantId) {
        return new AuthenticatedUser(
                2L,
                tenantId,
                "dispatcher@example.com",
                "Dispatch",
                "User",
                "secret",
                true,
                true,
                false,
                List.of(new SimpleGrantedAuthority(RoleName.ROLE_DISPATCHER.name())));
    }

    private AuthenticatedUser complianceAdmin(String tenantId) {
        return new AuthenticatedUser(4L, tenantId, "compliance@example.com", "Compliance", "User", "secret", true,
                true, false, List.of(new SimpleGrantedAuthority(RoleName.ROLE_COMPLIANCE_ADMIN.name())));
    }

    private AuthenticatedUser guardian(String tenantId) {
        return new AuthenticatedUser(3L, tenantId, "guardian@example.com", "Guard", "User", "secret", true, true,
                false, List.of(new SimpleGrantedAuthority(RoleName.ROLE_GUARDIAN.name())));
    }
}
