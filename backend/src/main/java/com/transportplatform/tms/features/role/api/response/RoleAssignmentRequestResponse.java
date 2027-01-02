package com.transportplatform.tms.features.role.api.response;

import com.transportplatform.tms.features.role.domain.RoleAssignmentAction;
import com.transportplatform.tms.features.role.domain.RoleAssignmentReason;
import com.transportplatform.tms.features.role.domain.RoleAssignmentRequestStatus;
import com.transportplatform.tms.features.role.domain.RoleScopeType;
import java.time.Instant;

public record RoleAssignmentRequestResponse(
        Long id,
        String requestKey,
        String tenantId,
        RoleScopeType scope,
        Long roleId,
        Long targetUserId,
        Long requesterUserId,
        Long reviewerUserId,
        RoleAssignmentAction action,
        RoleAssignmentRequestStatus status,
        RoleAssignmentReason reason,
        String reasonText,
        Instant requestedAt,
        Instant reviewedAt) {
}
