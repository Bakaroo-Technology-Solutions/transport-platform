package com.transportplatform.tms.features.role.api.response;

import com.transportplatform.tms.features.role.domain.RoleAssignmentReason;
import com.transportplatform.tms.features.role.domain.RoleAssignmentStatus;
import java.time.Instant;

public record StaffRoleAssignmentUserResponse(
        Long userId,
        String email,
        String firstName,
        String lastName,
        RoleAssignmentStatus status,
        RoleAssignmentReason reason,
        String reasonText,
        Instant assignedAt,
        Long assignedByUserId) {
}
