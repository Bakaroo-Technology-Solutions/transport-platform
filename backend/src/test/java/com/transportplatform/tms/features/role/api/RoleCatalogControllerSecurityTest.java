package com.transportplatform.tms.features.role.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.Method;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;

class RoleCatalogControllerSecurityTest {

    @Test
    void platformPermissionCatalogRequiresRoleViewPermission() throws NoSuchMethodException {
        Method method = RoleCatalogController.class.getMethod("getPlatformPermissions");

        assertThat(method.getAnnotation(GetMapping.class).value()).containsExactly("/platform/permissions");
        assertThat(method.getAnnotation(PreAuthorize.class).value())
                .isEqualTo("hasAuthority('PERMISSION_ROLE_VIEW')");
    }

    @Test
    void companyPermissionCatalogRequiresRoleViewPermission() throws NoSuchMethodException {
        Method method = RoleCatalogController.class.getMethod("getCompanyPermissions");

        assertThat(method.getAnnotation(GetMapping.class).value()).containsExactly("/company/permissions");
        assertThat(method.getAnnotation(PreAuthorize.class).value())
                .isEqualTo("hasAuthority('PERMISSION_ROLE_VIEW')");
    }
}
