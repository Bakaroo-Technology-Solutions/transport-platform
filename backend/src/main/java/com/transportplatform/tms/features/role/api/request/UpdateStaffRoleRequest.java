package com.transportplatform.tms.features.role.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.util.Set;

public record UpdateStaffRoleRequest(
        @NotBlank @Size(max = 120) String name,
        @NotBlank @Size(max = 500) String description,
        @NotEmpty Set<@NotBlank String> permissionKeys,
        @PositiveOrZero long expectedVersion) {
}
