package com.transportplatform.tms.features.legal.api;

public record LegalConsentStatusResponse(
        String privacyVersion,
        String termsVersion,
        boolean privacyAccepted,
        boolean termsAccepted,
        boolean required) {}
