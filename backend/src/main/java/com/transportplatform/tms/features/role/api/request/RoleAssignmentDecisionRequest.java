package com.transportplatform.tms.features.role.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RoleAssignmentDecisionRequest(
        @NotBlank @Size(max = 500) String reason) {
}
