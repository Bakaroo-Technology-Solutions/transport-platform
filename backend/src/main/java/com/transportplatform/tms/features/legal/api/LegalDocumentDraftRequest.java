package com.transportplatform.tms.features.legal.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record LegalDocumentDraftRequest(
        @NotNull @Min(0) Long draftRevision,
        @NotBlank @Size(max = 200) String title,
        @NotBlank @Size(max = 100) String effectiveDate,
        boolean draft,
        @Size(max = 500) String draftNotice,
        @NotEmpty @Size(max = 100) List<@NotNull @Valid LegalDocumentSection> sections) {}
