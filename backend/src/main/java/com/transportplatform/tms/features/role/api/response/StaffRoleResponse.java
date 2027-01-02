package com.transportplatform.tms.features.role.api.response;

import com.transportplatform.tms.features.role.domain.RoleScopeType;
import java.util.List;

public record StaffRoleResponse(
        Long id,
        String roleKey,
        String templateKey,
        String tenantId,
        RoleScopeType scope,
        String name,
        String description,
        boolean systemRole,
        boolean active,
        boolean assignable,
        List<String> permissionKeys,
        long activeAssignmentCount,
        long version) {
}
