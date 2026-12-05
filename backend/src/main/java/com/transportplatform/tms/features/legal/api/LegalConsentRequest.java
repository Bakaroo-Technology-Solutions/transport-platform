package com.transportplatform.tms.features.legal.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record LegalConsentRequest(
        @NotBlank String privacyVersion,
        @NotBlank String termsVersion,
        @NotNull Boolean privacyAccepted,
        @NotNull Boolean termsAccepted) {}
