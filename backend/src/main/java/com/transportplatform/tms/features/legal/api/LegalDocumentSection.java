package com.transportplatform.tms.features.legal.api;

import java.util.List;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

public record LegalDocumentSection(
        @NotBlank @Size(max = 160) String heading,
        @NotEmpty @Size(max = 50) List<@NotBlank @Size(max = 8000) String> paragraphs) {}
