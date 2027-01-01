package com.transportplatform.tms.features.role.api.request;

import com.transportplatform.tms.features.role.domain.RoleAssignmentReason;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;

public record BulkRoleAssignmentRequest(
        @NotEmpty @Size(max = 50) List<@NotNull @Positive Long> roleIds,
        @NotNull RoleAssignmentReason reason,
        @Size(max = 500) String reasonText) {
}
