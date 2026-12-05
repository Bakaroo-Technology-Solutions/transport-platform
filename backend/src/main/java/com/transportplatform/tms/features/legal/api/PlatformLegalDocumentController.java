package com.transportplatform.tms.features.legal.api;

import com.transportplatform.tms.common.response.ApiResponse;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.legal.application.LegalDocumentPublishingService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/platform/legal-documents")
@PreAuthorize("hasRole('PLATFORM_ADMIN')")
public class PlatformLegalDocumentController {
    private final LegalDocumentPublishingService service;
    private final CurrentAuthenticatedUserService currentUser;

    public PlatformLegalDocumentController(
            LegalDocumentPublishingService service, CurrentAuthenticatedUserService currentUser) {
        this.service = service;
        this.currentUser = currentUser;
    }

    @GetMapping
    public ApiResponse<List<LegalDocumentAdminResponse>> documents() {
        return ApiResponse.success(service.documents());
    }

    @PutMapping("/{documentId}/draft")
    public ApiResponse<LegalDocumentAdminResponse> saveDraft(
            @PathVariable String documentId, @Valid @RequestBody LegalDocumentDraftRequest request) {
        return ApiResponse.success(service.saveDraft(documentId, request, currentUser.requireCurrentUser().id()));
    }

    @PostMapping("/{documentId}/publish")
    public ApiResponse<LegalDocumentAdminResponse> publish(
            @PathVariable String documentId, @Valid @RequestBody PublishLegalDocumentRequest request) {
        return ApiResponse.success(service.publish(documentId, request, currentUser.requireCurrentUser().id()));
    }
}
