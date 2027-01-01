package com.transportplatform.tms.features.role.api.request;

import com.transportplatform.tms.features.role.domain.RoleAssignmentReason;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record StaffRoleActiveRequest(
        @NotNull Boolean active,
        @NotNull RoleAssignmentReason reason,
        @Size(max = 500) String reasonText) {
}
