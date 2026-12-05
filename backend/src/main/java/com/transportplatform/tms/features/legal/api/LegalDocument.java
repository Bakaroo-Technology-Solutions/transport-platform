package com.transportplatform.tms.features.legal.api;

import java.util.List;

public record LegalDocument(
        String id,
        String version,
        String title,
        String effectiveDate,
        boolean draft,
        String draftNotice,
        List<LegalDocumentSection> sections) {}
