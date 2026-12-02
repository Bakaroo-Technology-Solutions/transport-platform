package com.transportplatform.tms.features.settings.domain;

import com.transportplatform.tms.common.audit.AuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

@Entity
@Table(name = "tenant_service_configurations")
public class TenantServiceConfiguration extends AuditableEntity {

    @Id
    @Column(name = "tenant_id", nullable = false, length = 36)
    private String tenantId;

    @Column(name = "configuration_json", nullable = false, columnDefinition = "LONGTEXT")
    private String configurationJson;

    @Version
    @Column(name = "entity_version", nullable = false)
    private long version;

    public String getTenantId() {
        return tenantId;
    }

    public void setTenantId(String tenantId) {
        this.tenantId = tenantId;
    }

    public String getConfigurationJson() {
        return configurationJson;
    }

    public void setConfigurationJson(String configurationJson) {
        this.configurationJson = configurationJson;
    }

    public long getVersion() {
        return version;
    }
}
