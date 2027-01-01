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
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "user_role_assignments")
public class UserRoleAssignment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "role_id", nullable = false)
    private StaffRole role;

    @Column(name = "tenant_id", length = 36)
    private String tenantId;

    @Enumerated(EnumType.STRING)
    @Column(name = "scope_type", nullable = false, length = 16)
    private RoleScopeType scopeType;

    @Enumerated(EnumType.STRING)
    @Column(name = "assignment_status", nullable = false, length = 16)
    private RoleAssignmentStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "reason_code", nullable = false, length = 40)
    private RoleAssignmentReason reason;

    @Column(name = "reason_text", length = 500)
    private String reasonText;

    @Column(name = "assigned_by_user_id")
    private Long assignedByUserId;

    @Column(name = "assigned_at", nullable = false)
    private Instant assignedAt;

    @Column(name = "revoked_by_user_id")
    private Long revokedByUserId;

    @Column(name = "revoked_at")
    private Instant revokedAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected UserRoleAssignment() {
    }

    public UserRoleAssignment(Long userId, StaffRole role, String tenantId, RoleScopeType scopeType,
            RoleAssignmentReason reason, String reasonText, Long actorId, Instant now) {
        this.userId = userId;
        this.role = role;
        this.tenantId = tenantId;
        this.scopeType = scopeType;
        this.status = RoleAssignmentStatus.ACTIVE;
        this.reason = reason;
        this.reasonText = reasonText;
        this.assignedByUserId = actorId;
        this.assignedAt = now;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public RoleAssignmentStatus getStatus() {
        return status;
    }

    public void activate(RoleAssignmentReason reason, String reasonText, Long actorId, Instant now) {
        this.status = RoleAssignmentStatus.ACTIVE;
        this.reason = reason;
        this.reasonText = reasonText;
        this.assignedByUserId = actorId;
        this.assignedAt = now;
        this.revokedByUserId = null;
        this.revokedAt = null;
        this.updatedAt = now;
    }

    public void deactivate(RoleAssignmentReason reason, String reasonText, Long actorId, Instant now) {
        this.status = RoleAssignmentStatus.INACTIVE;
        this.reason = reason;
        this.reasonText = reasonText;
        this.revokedByUserId = actorId;
        this.revokedAt = now;
        this.updatedAt = now;
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public StaffRole getRole() {
        return role;
    }

    public String getTenantId() {
        return tenantId;
    }

    public RoleScopeType getScopeType() {
        return scopeType;
    }

    public RoleAssignmentReason getReason() {
        return reason;
    }

    public String getReasonText() {
        return reasonText;
    }

    public Long getAssignedByUserId() {
        return assignedByUserId;
    }

    public Instant getAssignedAt() {
        return assignedAt;
    }
}
