package com.transportplatform.tms.features.saas.application;
import com.transportplatform.tms.common.exception.*;
import com.transportplatform.tms.features.settings.application.TenantServiceConfigurationService;
import com.transportplatform.tms.features.settings.domain.TenantApplicationModule;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import java.util.*;
/** Mirrors runtime module resolution without caching authorization across tenants. */
@Component
public class TenantModulePolicy {
    private final TenantFeatureResolutionService features;
    private final TenantServiceConfigurationService serviceConfiguration;
    public TenantModulePolicy(
            TenantFeatureResolutionService features,
            TenantServiceConfigurationService serviceConfiguration) {
        this.features = features;
        this.serviceConfiguration = serviceConfiguration;
    }
    public void requireEnabled(String tenantId, String... modules) {
        if (tenantId == null || tenantId.isBlank()) throw denied();
        var resolved = new HashMap<String, Boolean>();
        for (var flag : features.resolveForTenant(tenantId)) {
            resolved.put(flag.flagCode(), flag.enabled()); resolved.put(flag.moduleKey(), flag.enabled());
        }
        for (String module : modules) {
            if (!resolved.getOrDefault(module, true)) throw denied();
            try {
                if (!serviceConfiguration.isModuleEnabled(tenantId, TenantApplicationModule.valueOf(module))) {
                    throw denied();
                }
            } catch (IllegalArgumentException notConfigurableModule) {
                // Older route policies may use a feature key that is not a tenant module.
            }
        }
    }
    private ApiException denied() { return new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, "This module is not enabled for your workspace."); }
}
