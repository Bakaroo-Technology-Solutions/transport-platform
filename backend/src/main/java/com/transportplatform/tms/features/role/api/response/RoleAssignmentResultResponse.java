package com.transportplatform.tms.features.role.api.response;

import com.transportplatform.tms.features.role.domain.RoleAssignmentStatus;

public record RoleAssignmentResultResponse(
        Long userId,
        Long roleId,
        RoleAssignmentStatus assignmentStatus,
        String requestKey,
        boolean approvalRequired) {
}
