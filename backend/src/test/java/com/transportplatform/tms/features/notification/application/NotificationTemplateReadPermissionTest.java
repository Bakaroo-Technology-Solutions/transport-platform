package com.transportplatform.tms.features.notification.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.notification.domain.NotificationRepository;
import com.transportplatform.tms.features.notification.domain.NotificationTemplateRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

class NotificationTemplateReadPermissionTest {

    private final CurrentAuthenticatedUserService currentUser = mock(CurrentAuthenticatedUserService.class);
    private final NotificationAccessService access = new NotificationAccessService(
            currentUser, mock(NotificationRepository.class), mock(NotificationTemplateRepository.class));

    @Test
    void templateViewPermissionAllowsTenantScopedRead() {
        when(currentUser.requireCurrentUser()).thenReturn(actor("tenant-a", "PERMISSION_NOTIFICATION_TEMPLATE_VIEW"));

        assertThat(access.requireCompanyAdminTenantId(
                com.transportplatform.tms.features.role.domain.TransportPermission.NOTIFICATION_TEMPLATE_VIEW))
                .isEqualTo("tenant-a");
    }

    @Test
    void unrelatedTemplateUpdatePermissionDoesNotGrantTemplateRead() {
        when(currentUser.requireCurrentUser()).thenReturn(actor("tenant-a", "PERMISSION_NOTIFICATION_TEMPLATE_UPDATE"));

        assertThatThrownBy(() -> access.requireCompanyAdminTenantId(
                com.transportplatform.tms.features.role.domain.TransportPermission.NOTIFICATION_TEMPLATE_VIEW))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void platformIdentityCannotUseTenantTemplateReadPermission() {
        when(currentUser.requireCurrentUser()).thenReturn(actor(null, "PERMISSION_NOTIFICATION_TEMPLATE_VIEW"));

        assertThatThrownBy(() -> access.requireCompanyAdminTenantId(
                com.transportplatform.tms.features.role.domain.TransportPermission.NOTIFICATION_TEMPLATE_VIEW))
                .isInstanceOf(ApiException.class);
    }

    private AuthenticatedUser actor(String tenantId, String authority) {
        return new AuthenticatedUser(7L, tenantId, "admin@example.test", "Test", "Admin", "", true, true, false,
                List.of(new SimpleGrantedAuthority(authority)));
    }
}
