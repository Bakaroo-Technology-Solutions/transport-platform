package com.transportplatform.tms.features.role.api.response;

import java.util.List;

public record PermissionCatalogItemResponse(
        String name,
        String domain,
        String operation,
        String description,
        List<String> sensitivities) {
}
