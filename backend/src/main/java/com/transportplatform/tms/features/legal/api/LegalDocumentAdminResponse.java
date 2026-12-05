package com.transportplatform.tms.features.legal.api;

import java.util.List;

public record LegalDocumentAdminResponse(
        String id,
        String version,
        String title,
        String effectiveDate,
        boolean draft,
        String draftNotice,
        List<LegalDocumentSection> sections,
        long draftRevision,
        long publishedRevision,
        boolean hasSavedDraft,
        boolean hasUnpublishedChanges) {}
