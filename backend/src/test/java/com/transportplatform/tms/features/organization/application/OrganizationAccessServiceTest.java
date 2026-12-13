package com.transportplatform.tms.features.organization.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.auth.domain.RoleName;
import com.transportplatform.tms.features.organization.domain.ContractRepository;
import com.transportplatform.tms.features.organization.domain.Contract;
import com.transportplatform.tms.features.organization.domain.OrganizationContactRepository;
import com.transportplatform.tms.features.organization.domain.OrganizationContact;
import com.transportplatform.tms.features.organization.domain.Organization;
import com.transportplatform.tms.features.organization.domain.OrganizationRepository;
import com.transportplatform.tms.features.organization.domain.ServiceArea;
import com.transportplatform.tms.features.organization.domain.ServiceAreaRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

class OrganizationAccessServiceTest {

    @Test
    void permitsDispatcherUsingSameTenantScopeAsControllerPolicy() {
        OrganizationAccessService service = service(RoleName.ROLE_DISPATCHER, "tenant-1");
        assertEquals("tenant-1", service.requireCompanyTenantId());
    }

    @Test
    void rejectsBillingAdminEvenWhenTenantIsPresent() {
        assertThrows(ApiException.class, () -> service(RoleName.ROLE_BILLING_ADMIN, "tenant-1").requireCompanyTenantId());
    }

    @Test
    void rejectsAllowedRoleWithoutTenant() {
        assertThrows(ApiException.class, () -> service(RoleName.ROLE_TENANT_ADMIN, null).requireCompanyTenantId());
    }

    @Test
    void everyOrganizationResourceLookupIncludesAuthenticatedTenant() {
        OrganizationRepository organizations = mock(OrganizationRepository.class);
        OrganizationContactRepository contacts = mock(OrganizationContactRepository.class);
        ContractRepository contracts = mock(ContractRepository.class);
        ServiceAreaRepository areas = mock(ServiceAreaRepository.class);
        var service = service(RoleName.ROLE_TENANT_ADMIN, "tenant-1", organizations, contacts, contracts, areas);
        Organization organization = new Organization();
        OrganizationContact contact = new OrganizationContact();
        Contract contract = new Contract();
        ServiceArea area = new ServiceArea();
        when(organizations.findByIdAndTenantId(4L, "tenant-1")).thenReturn(Optional.of(organization));
        when(contacts.findByIdAndTenantId(5L, "tenant-1")).thenReturn(Optional.of(contact));
        when(contracts.findByIdAndTenantId(6L, "tenant-1")).thenReturn(Optional.of(contract));
        when(areas.findByIdAndTenantId(7L, "tenant-1")).thenReturn(Optional.of(area));

        service.findOrganizationForCompanyScope(4L);
        service.findOrganizationContactForCompanyScope(5L);
        service.findContractForCompanyScope(6L);
        service.findServiceAreaForCompanyScope(7L);

        verify(organizations).findByIdAndTenantId(4L, "tenant-1");
        verify(contacts).findByIdAndTenantId(5L, "tenant-1");
        verify(contracts).findByIdAndTenantId(6L, "tenant-1");
        verify(areas).findByIdAndTenantId(7L, "tenant-1");
    }

    private OrganizationAccessService service(RoleName role, String tenantId) {
        return service(role, tenantId, mock(OrganizationRepository.class), mock(OrganizationContactRepository.class),
                mock(ContractRepository.class), mock(ServiceAreaRepository.class));
    }

    private OrganizationAccessService service(RoleName role, String tenantId,
            OrganizationRepository organizations, OrganizationContactRepository contacts,
            ContractRepository contracts, ServiceAreaRepository areas) {
        CurrentAuthenticatedUserService current = mock(CurrentAuthenticatedUserService.class);
        AuthenticatedUser user = new AuthenticatedUser(
                1L, tenantId, "admin@example.test", "Test", "Admin", "", true, true, false,
                List.of(new SimpleGrantedAuthority(role.name())));
        when(current.requireCurrentUser()).thenReturn(user);
        return new OrganizationAccessService(
                current,
                organizations, contacts, contracts, areas);
    }

}
