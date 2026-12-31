package com.transportplatform.tms.features.settings.api;

import com.transportplatform.tms.common.response.ApiResponse;
import com.transportplatform.tms.features.settings.api.request.TenantServiceConfigurationRequest;
import com.transportplatform.tms.features.settings.api.response.TenantServiceConfigurationResponse;
import com.transportplatform.tms.features.settings.application.TenantServiceConfigurationService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class TenantServiceConfigurationController {

    private final TenantServiceConfigurationService service;

    public TenantServiceConfigurationController(TenantServiceConfigurationService service) {
        this.service = service;
    }

    @GetMapping("/company/settings/service-profile")
    @PreAuthorize("hasAuthority('PERMISSION_COMPANY_SETTINGS_VIEW')")
    public ApiResponse<TenantServiceConfigurationResponse> get() {
        return ApiResponse.success(service.getForCurrentTenant());
    }

    @PutMapping("/company/settings/service-profile")
    @PreAuthorize("hasAuthority('PERMISSION_COMPANY_SETTINGS_UPDATE')")
    public ApiResponse<TenantServiceConfigurationResponse> update(
            @Valid @RequestBody TenantServiceConfigurationRequest request) {
        return ApiResponse.success(service.updateForCurrentTenant(request));
    }
}
