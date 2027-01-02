package com.transportplatform.tms.features.role.api;

import com.transportplatform.tms.common.response.ApiResponse;
import com.transportplatform.tms.features.role.api.response.RoleCatalogItemResponse;
import com.transportplatform.tms.features.role.api.response.PermissionCatalogItemResponse;
import com.transportplatform.tms.features.role.application.RoleCatalogService;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class RoleCatalogController {

    private final RoleCatalogService roleCatalogService;

    public RoleCatalogController(RoleCatalogService roleCatalogService) {
        this.roleCatalogService = roleCatalogService;
    }

    @GetMapping("/platform/roles")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<RoleCatalogItemResponse>> getPlatformRoles() {
        return ApiResponse.success(roleCatalogService.getPlatformRoleCatalog());
    }

    @GetMapping("/company/roles")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<RoleCatalogItemResponse>> getCompanyRoles() {
        return ApiResponse.success(roleCatalogService.getCompanyRoleCatalog());
    }

    @GetMapping("/platform/permissions")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<PermissionCatalogItemResponse>> getPlatformPermissions() {
        return ApiResponse.success(roleCatalogService.getPlatformPermissionCatalog());
    }

    @GetMapping("/company/permissions")
    @PreAuthorize("hasAuthority('PERMISSION_ROLE_VIEW')")
    public ApiResponse<List<PermissionCatalogItemResponse>> getCompanyPermissions() {
        return ApiResponse.success(roleCatalogService.getCompanyPermissionCatalog());
    }
}