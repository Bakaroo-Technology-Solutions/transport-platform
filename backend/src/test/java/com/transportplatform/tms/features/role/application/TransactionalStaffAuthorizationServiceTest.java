package com.transportplatform.tms.features.role.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import com.transportplatform.tms.features.role.domain.UserRoleAssignmentRepository;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

class TransactionalStaffAuthorizationServiceTest {

    @Test
    void revalidatesPermissionAgainstLockedDatabaseAssignments() {
        CurrentAuthenticatedUserService currentUser = mock(CurrentAuthenticatedUserService.class);
        UserRoleAssignmentRepository assignments = mock(UserRoleAssignmentRepository.class);
        EffectivePermissionService permissions = new EffectivePermissionService(assignments);
        TransactionalStaffAuthorizationService authorization =
                new TransactionalStaffAuthorizationService(currentUser, permissions);
        AuthenticatedUser actor = actorWith("PERMISSION_RIDE_VIEW");
        when(currentUser.requireCurrentUser()).thenReturn(actor);
        when(assignments.lockEffectivePermissionKeys(17L, "tenant-a")).thenReturn(List.of("RIDE_VIEW"));

        assertThat(authorization.requirePermission(TransportPermission.RIDE_VIEW)).isSameAs(actor);
        verify(assignments).lockEffectivePermissionKeys(17L, "tenant-a");
    }

    @Test
    void staleAuthenticationAuthorityCannotAuthorizeARevokedPermission() {
        CurrentAuthenticatedUserService currentUser = mock(CurrentAuthenticatedUserService.class);
        UserRoleAssignmentRepository assignments = mock(UserRoleAssignmentRepository.class);
        TransactionalStaffAuthorizationService authorization =
                new TransactionalStaffAuthorizationService(
                        currentUser, new EffectivePermissionService(assignments));
        when(currentUser.requireCurrentUser()).thenReturn(actorWith("PERMISSION_RIDE_VIEW"));
        when(assignments.lockEffectivePermissionKeys(17L, "tenant-a")).thenReturn(List.of());

        assertThatThrownBy(() -> authorization.requirePermission(TransportPermission.RIDE_VIEW))
                .isInstanceOf(com.transportplatform.tms.common.exception.ApiException.class)
                .hasMessageContaining("no longer assigned");
    }

    @Test
    void delegationRequiresEveryRequestedPermissionToRemainAssigned() {
        CurrentAuthenticatedUserService currentUser = mock(CurrentAuthenticatedUserService.class);
        UserRoleAssignmentRepository assignments = mock(UserRoleAssignmentRepository.class);
        TransactionalStaffAuthorizationService authorization =
                new TransactionalStaffAuthorizationService(
                        currentUser, new EffectivePermissionService(assignments));
        when(currentUser.requireCurrentUser()).thenReturn(actorWith("PERMISSION_RIDE_VIEW"));
        when(assignments.lockEffectivePermissionKeys(17L, "tenant-a")).thenReturn(List.of("RIDE_VIEW"));

        assertThatThrownBy(() -> authorization.requirePermissionKeys(Set.of("RIDE_VIEW", "PAYMENT_VIEW")))
                .isInstanceOf(com.transportplatform.tms.common.exception.ApiException.class)
                .hasMessageContaining("One or more required permissions");
    }

    private AuthenticatedUser actorWith(String authority) {
        return new AuthenticatedUser(17L, "tenant-a", "actor@example.test", "Test", "Actor", "",
                true, true, false, List.of(new SimpleGrantedAuthority(authority)));
    }
}
