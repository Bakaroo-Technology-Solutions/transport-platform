package com.transportplatform.tms.features.role.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "permissions")
public class PermissionRecord {

    @Id
    @Column(name = "permission_key", nullable = false, length = 120)
    private String permissionKey;

    @Column(name = "domain_key", nullable = false, length = 64)
    private String domainKey;

    @Column(name = "operation_key", nullable = false, length = 64)
    private String operationKey;

    @Column(name = "description", nullable = false, length = 500)
    private String description;

    @Column(name = "sensitivity_codes", nullable = false, length = 160)
    private String sensitivityCodes;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected PermissionRecord() {
    }

    public PermissionRecord(String permissionKey, String domainKey, String operationKey,
            String description, String sensitivityCodes, Instant now) {
        this.permissionKey = permissionKey;
        this.domainKey = domainKey;
        this.operationKey = operationKey;
        this.description = description;
        this.sensitivityCodes = sensitivityCodes;
        this.active = true;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public String getPermissionKey() {
        return permissionKey;
    }

    public String getDomainKey() {
        return domainKey;
    }

    public String getOperationKey() {
        return operationKey;
    }

    public String getDescription() {
        return description;
    }

    public String getSensitivityCodes() {
        return sensitivityCodes;
    }

    public boolean isActive() {
        return active;
    }

    public void updateDefinition(String domainKey, String operationKey, String description,
            String sensitivityCodes, Instant now) {
        this.domainKey = domainKey;
        this.operationKey = operationKey;
        this.description = description;
        this.sensitivityCodes = sensitivityCodes;
        this.active = true;
        this.updatedAt = now;
    }
}
