package com.transportplatform.tms.features.role.application;

import com.transportplatform.tms.features.auth.domain.AppUserRepository;
import com.transportplatform.tms.features.auth.domain.RoleName;
import com.transportplatform.tms.features.role.api.response.RoleCatalogItemResponse;
import com.transportplatform.tms.features.role.api.response.PermissionCatalogItemResponse;
import com.transportplatform.tms.features.role.domain.PermissionSensitivity;
import com.transportplatform.tms.features.role.domain.PermissionDomain;
import com.transportplatform.tms.features.role.domain.SystemRoleTemplate;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RoleCatalogService {

    private final AppUserRepository appUserRepository;
    private final TransactionalStaffAuthorizationService authorizationService;

    public RoleCatalogService(AppUserRepository appUserRepository,
            TransactionalStaffAuthorizationService authorizationService) {
        this.appUserRepository = appUserRepository;
        this.authorizationService = authorizationService;
    }

    // Permission validation takes a pessimistic lock so revocation cannot race an authorized read.
    // Keep this transaction writable even though the catalog data itself is read-only.
    @Transactional
    public List<RoleCatalogItemResponse> getPlatformRoleCatalog() {
        requirePlatformScope();
        return Arrays.stream(RoleName.values())
                .map(role -> toResponse(role, null))
                .toList();
    }

    @Transactional
    public List<RoleCatalogItemResponse> getCompanyRoleCatalog() {
        String tenantId = requireTenantScope();
        return Arrays.stream(RoleName.values())
                .filter(role -> role != RoleName.ROLE_PLATFORM_ADMIN)
                .map(role -> toResponse(role, tenantId))
                .toList();
    }

    @Transactional
    public List<PermissionCatalogItemResponse> getPlatformPermissionCatalog() {
        requirePlatformScope();
        return permissionCatalog();
    }

    @Transactional
    public List<PermissionCatalogItemResponse> getCompanyPermissionCatalog() {
        requireTenantScope();
        Set<PermissionDomain> nonStaffDomains = Set.of(
                PermissionDomain.PLATFORM_ADMINISTRATION,
                PermissionDomain.COMPANY_APPLICATIONS,
                PermissionDomain.SUBSCRIPTION_MANAGEMENT,
                PermissionDomain.FEATURE_FLAGS,
                PermissionDomain.DRIVER_PORTAL,
                PermissionDomain.RIDER_GUARDIAN_PORTAL,
                PermissionDomain.ORGANIZATION_PORTAL);
        return Arrays.stream(TransportPermission.values())
                .filter(permission -> !nonStaffDomains.contains(permission.domain())
                        && !permission.name().equals("NOTIFICATION_DELIVERY_HEALTH_VIEW"))
                .map(this::toPermissionCatalogItem)
                .toList();
    }

    private RoleCatalogItemResponse toResponse(RoleName role, String tenantId) {
        SystemRoleTemplate template = SystemRoleTemplate.forRole(role);
        return new RoleCatalogItemResponse(
                role.name(),
                template.displayName(),
                template.description(),
                template.scope(),
                template.assignable(),
                tenantId == null ? appUserRepository.countByRole(role)
                        : appUserRepository.countByRoleAndTenantScope(role, tenantId),
                template.permissions().stream().map(Enum::name).sorted().toList());
    }

    private List<PermissionCatalogItemResponse> permissionCatalog() {
        return Arrays.stream(TransportPermission.values())
                .map(this::toPermissionCatalogItem)
                .toList();
    }

    private PermissionCatalogItemResponse toPermissionCatalogItem(TransportPermission permission) {
        return new PermissionCatalogItemResponse(
                permission.name(),
                permission.domain().displayName(),
                permission.operation(),
                permission.description(),
                permission.sensitivities().stream().map(PermissionSensitivity::name).sorted().toList());
    }

    private void requirePlatformScope() {
        var user = authorizationService.requirePermission(TransportPermission.ROLE_VIEW);
        if (user.tenantId() != null) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Platform role-management access is required.");
        }
    }

    private String requireTenantScope() {
        var user = authorizationService.requirePermission(TransportPermission.ROLE_VIEW);
        if (user.tenantId() == null || user.tenantId().isBlank()) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "Tenant role-management access is required.");
        }
        return user.tenantId();
    }
}
