package com.transportplatform.tms.features.role.application;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import java.util.Set;
import java.util.Objects;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TransactionalStaffAuthorizationService {

    private final CurrentAuthenticatedUserService currentUserService;
    private final EffectivePermissionService effectivePermissionService;

    public TransactionalStaffAuthorizationService(CurrentAuthenticatedUserService currentUserService,
            EffectivePermissionService effectivePermissionService) {
        this.currentUserService = currentUserService;
        this.effectivePermissionService = effectivePermissionService;
    }

    @Transactional
    public AuthenticatedUser requirePermission(TransportPermission permission) {
        Objects.requireNonNull(permission, "permission");
        AuthenticatedUser user = currentUserService.requireCurrentUser();
        return requirePermissionKeys(user, Set.of(permission.name()));
    }

    @Transactional
    public AuthenticatedUser requirePermissionKeys(Set<String> permissionKeys) {
        Objects.requireNonNull(permissionKeys, "permissionKeys");
        AuthenticatedUser user = currentUserService.requireCurrentUser();
        return requirePermissionKeys(user, permissionKeys);
    }

    private AuthenticatedUser requirePermissionKeys(AuthenticatedUser user, Set<String> permissionKeys) {
        if (!effectivePermissionService.lockCurrentPermissionKeys(user.id(), user.tenantId())
                .containsAll(permissionKeys)) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "One or more required permissions are no longer assigned to the current user.");
        }
        return user;
    }
}
