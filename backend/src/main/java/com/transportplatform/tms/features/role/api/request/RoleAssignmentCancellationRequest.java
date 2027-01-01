package com.transportplatform.tms.features.role.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RoleAssignmentCancellationRequest(
        @NotBlank @Size(max = 500) String reason) {
}
