package com.transportplatform.tms.features.legal.api;

import com.transportplatform.tms.common.response.ApiResponse;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.legal.application.LegalConsentService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/v1/legal")
public class LegalConsentController {
    private final LegalConsentService legalConsentService;
    private final CurrentAuthenticatedUserService currentUser;

    public LegalConsentController(LegalConsentService legalConsentService,
            CurrentAuthenticatedUserService currentUser) {
        this.legalConsentService = legalConsentService;
        this.currentUser = currentUser;
    }

    @GetMapping("/documents/current")
    public ApiResponse<java.util.List<LegalDocument>> currentDocuments() {
        return ApiResponse.success(legalConsentService.currentDocuments());
    }

    @GetMapping("/consents/status")
    public ApiResponse<LegalConsentStatusResponse> status() {
        var user = currentUser.requireCurrentUser();
        return ApiResponse.success(legalConsentService.status(user.id(), !user.isPlatformAdmin()));
    }

    @PostMapping("/consents")
    public ApiResponse<LegalConsentStatusResponse> accept(@Valid @RequestBody LegalConsentRequest request,
            @RequestHeader(value = "X-Client-Platform", required = false) String clientPlatform) {
        var user = currentUser.requireCurrentUser();
        String platform = "mobile".equalsIgnoreCase(clientPlatform) ? "MOBILE" : "WEB";
        return ApiResponse.success(legalConsentService.accept(
                user.id(), user.tenantId(), platform, request));
    }
}
