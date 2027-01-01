package com.transportplatform.tms.features.role.api.response;

import com.transportplatform.tms.features.role.domain.RoleAssignmentAuditEvent;
import com.transportplatform.tms.features.role.domain.RoleAssignmentReason;
import com.transportplatform.tms.features.role.domain.RoleAssignmentStatus;
import java.time.Instant;

public record RoleAssignmentAuditResponse(
        Long id,
        String tenantId,
        Long roleId,
        String roleName,
        Long targetUserId,
        Long actorUserId,
        String requestKey,
        RoleAssignmentAuditEvent event,
        RoleAssignmentStatus previousStatus,
        RoleAssignmentStatus resultingStatus,
        RoleAssignmentReason reason,
        String reasonText,
        String changeSummary,
        Instant occurredAt) {
}
