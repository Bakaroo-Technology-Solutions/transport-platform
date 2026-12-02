package com.transportplatform.tms.features.settings.domain;

import org.springframework.data.jpa.repository.JpaRepository;

public interface TenantServiceConfigurationRepository
        extends JpaRepository<TenantServiceConfiguration, String> {
}
