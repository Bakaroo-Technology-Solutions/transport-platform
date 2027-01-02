package com.transportplatform.tms.features.role.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.features.role.domain.UserRoleAssignmentRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

class EffectivePermissionServiceTest {

    @Test
    void resolvesAuthoritiesOnlyFromTheCurrentUsersDatabaseAssignments() {
        UserRoleAssignmentRepository assignments = org.mockito.Mockito.mock(UserRoleAssignmentRepository.class);
        when(assignments.findEffectivePermissionKeys(17L, "tenant-a"))
                .thenReturn(List.of("RIDE_VIEW", "RIDE_CANCEL"));
        EffectivePermissionService service = new EffectivePermissionService(assignments);

        assertThat(service.resolveAuthorities(17L, "tenant-a"))
                .containsExactlyInAnyOrder(
                        new SimpleGrantedAuthority("PERMISSION_RIDE_VIEW"),
                        new SimpleGrantedAuthority("PERMISSION_RIDE_CANCEL"));
        verify(assignments).findEffectivePermissionKeys(17L, "tenant-a");
    }
}
