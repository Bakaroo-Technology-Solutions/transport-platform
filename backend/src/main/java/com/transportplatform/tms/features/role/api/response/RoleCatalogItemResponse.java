package com.transportplatform.tms.features.role.api.response;

import java.util.List;

public record RoleCatalogItemResponse(
        String name,
        String displayName,
        String description,
        String scope,
        boolean assignable,
        long userCount,
        List<String> permissions) {
}