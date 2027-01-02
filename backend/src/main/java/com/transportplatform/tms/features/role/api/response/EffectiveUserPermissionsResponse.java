package com.transportplatform.tms.features.role.api.response;

import java.util.List;

public record EffectiveUserPermissionsResponse(
        Long userId,
        String tenantId,
        List<String> permissionKeys) {
}
