package com.transportplatform.tms.features.legal.api;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record PublishLegalDocumentRequest(
        @NotNull @Min(1) Long draftRevision,
        @NotBlank String expectedCurrentVersion) {}
