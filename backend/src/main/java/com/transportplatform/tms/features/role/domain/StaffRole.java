package com.transportplatform.tms.features.role.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Set;

@Entity
@Table(name = "roles")
public class StaffRole {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "role_key", nullable = false, unique = true, length = 160)
    private String roleKey;

    @Column(name = "template_key", length = 64)
    private String templateKey;

    @Column(name = "tenant_id", length = 36)
    private String tenantId;

    @Enumerated(EnumType.STRING)
    @Column(name = "scope_type", nullable = false, length = 16)
    private RoleScopeType scopeType;

    @Column(name = "display_name", nullable = false, length = 120)
    private String displayName;

    @Column(name = "description", nullable = false, length = 500)
    private String description;

    @Column(name = "system_role", nullable = false)
    private boolean systemRole;

    @Column(name = "active", nullable = false)
    private boolean active;

    @Column(name = "assignable", nullable = false)
    private boolean assignable;

    @Column(name = "version", nullable = false)
    private long version;

    @Column(name = "created_by", nullable = false, length = 100, updatable = false)
    private String createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_by", nullable = false, length = 100)
    private String updatedBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "role_permissions",
            joinColumns = @JoinColumn(name = "role_id"),
            inverseJoinColumns = @JoinColumn(name = "permission_key"))
    private Set<PermissionRecord> permissions = new LinkedHashSet<>();

    protected StaffRole() {
    }

    public StaffRole(String roleKey, String templateKey, String tenantId, RoleScopeType scopeType,
            String displayName, String description, boolean systemRole, boolean active,
            boolean assignable, String actor, Instant now) {
        this.roleKey = roleKey;
        this.templateKey = templateKey;
        this.tenantId = tenantId;
        this.scopeType = scopeType;
        this.displayName = displayName;
        this.description = description;
        this.systemRole = systemRole;
        this.active = active;
        this.assignable = assignable;
        this.version = 0;
        this.createdBy = actor;
        this.createdAt = now;
        this.updatedBy = actor;
        this.updatedAt = now;
    }

    public void updateDefinition(String displayName, String description, Set<PermissionRecord> permissions,
            String actor, Instant now) {
        this.displayName = displayName;
        this.description = description;
        this.permissions = new LinkedHashSet<>(permissions);
        this.updatedBy = actor;
        this.updatedAt = now;
        this.version++;
    }

    public void replacePermissions(Set<PermissionRecord> permissions, String actor, Instant now) {
        this.permissions = new LinkedHashSet<>(permissions);
        this.updatedBy = actor;
        this.updatedAt = now;
        this.version++;
    }

    public void setActive(boolean active, String actor, Instant now) {
        this.active = active;
        this.updatedBy = actor;
        this.updatedAt = now;
        this.version++;
    }

    public Long getId() {
        return id;
    }

    public String getRoleKey() {
        return roleKey;
    }

    public String getTemplateKey() {
        return templateKey;
    }

    public String getTenantId() {
        return tenantId;
    }

    public RoleScopeType getScopeType() {
        return scopeType;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getDescription() {
        return description;
    }

    public boolean isSystemRole() {
        return systemRole;
    }

    public boolean isActive() {
        return active;
    }

    public boolean isAssignable() {
        return assignable;
    }

    public long getVersion() {
        return version;
    }

    public Set<PermissionRecord> getPermissions() {
        return Set.copyOf(permissions);
    }
}
