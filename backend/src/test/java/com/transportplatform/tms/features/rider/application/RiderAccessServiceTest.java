package com.transportplatform.tms.features.rider.application;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.rider.domain.RiderRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

class RiderAccessServiceTest {

    @Test
    void onlyTenantAdminsCanChangeMedicaidEligibility() {
        var currentUser = mock(CurrentAuthenticatedUserService.class);
        var access = new RiderAccessService(currentUser, mock(RiderRepository.class));
        when(currentUser.requireCurrentUser()).thenReturn(user("ROLE_DISPATCHER"));

        assertThrows(ApiException.class, access::requireTenantAdmin);

        when(currentUser.requireCurrentUser()).thenReturn(user("ROLE_TENANT_ADMIN"));
        access.requireTenantAdmin();
    }

    private AuthenticatedUser user(String role) {
        return new AuthenticatedUser(
                1L,
                "tenant-a",
                "admin@example.test",
                "Tenant",
                "User",
                "",
                true,
                true,
                false,
                List.of(new SimpleGrantedAuthority(role)));
    }
}
