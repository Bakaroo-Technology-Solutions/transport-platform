package com.transportplatform.tms.features.incident.application;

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
import com.transportplatform.tms.features.role.domain.TransportPermission;
import com.transportplatform.tms.features.incident.domain.IncidentRepository;

@ExtendWith(MockitoExtension.class)
class IncidentAccessServiceTest {

    @Mock
    private CurrentAuthenticatedUserService currentAuthenticatedUserService;

    @Mock
    private IncidentRepository incidentRepository;

    @Test
    void findCompanyIncidentRejectsCrossTenantResourceId() {
        IncidentAccessService service = new IncidentAccessService(currentAuthenticatedUserService, incidentRepository);
        when(currentAuthenticatedUserService.requirePermission(TransportPermission.INCIDENT_VIEW))
                .thenReturn(companyAdmin("tenant-a"));
        when(incidentRepository.findByIdAndTenantId(55L, "tenant-a")).thenReturn(Optional.empty());

        ApiException exception = assertThrows(ApiException.class, () -> service.findCompanyIncident(55L));

        assertEquals("RESOURCE_NOT_FOUND", exception.getErrorCode().name());
        verify(incidentRepository).findByIdAndTenantId(55L, "tenant-a");
    }

    @Test
    void requireCompanyAdminAcceptsComplianceAdminRole() {
        IncidentAccessService service = new IncidentAccessService(currentAuthenticatedUserService, incidentRepository);
        when(currentAuthenticatedUserService.requirePermission(TransportPermission.INCIDENT_VIEW))
                .thenReturn(complianceAdmin("tenant-a"));

        assertEquals("tenant-a", service.requireCompanyAdmin().tenantId());
    }

    @Test
    void requireCompanyAdminRejectsUnsupportedRole() {
        IncidentAccessService service = new IncidentAccessService(currentAuthenticatedUserService, incidentRepository);
        when(currentAuthenticatedUserService.requirePermission(TransportPermission.INCIDENT_VIEW))
                .thenReturn(dispatcher(null));

        ApiException exception = assertThrows(ApiException.class, service::requireCompanyAdmin);

        assertEquals("FORBIDDEN", exception.getErrorCode().name());
        verify(currentAuthenticatedUserService).requirePermission(TransportPermission.INCIDENT_VIEW);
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
                List.of(new SimpleGrantedAuthority("ROLE_TENANT_ADMIN")));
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
                List.of(new SimpleGrantedAuthority("ROLE_DISPATCHER")));
    }

    private AuthenticatedUser complianceAdmin(String tenantId) {
        return new AuthenticatedUser(3L, tenantId, "compliance@example.com", "Compliance", "User", "secret", true,
                true, false, List.of(new SimpleGrantedAuthority("ROLE_COMPLIANCE_ADMIN")));
    }
}
