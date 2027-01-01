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
@Table(name = "role_assignment_audit_history")
public class RoleAssignmentAuditHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "source_key", unique = true, length = 160)
    private String sourceKey;

    @Column(name = "tenant_id", length = 36)
    private String tenantId;

    @Enumerated(EnumType.STRING)
    @Column(name = "scope_type", nullable = false, length = 16)
    private RoleScopeType scopeType;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "role_id", nullable = false)
    private StaffRole role;

    @Column(name = "target_user_id")
    private Long targetUserId;

    @Column(name = "actor_user_id")
    private Long actorUserId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "request_id")
    private RoleAssignmentRequest request;

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false, length = 24)
    private RoleAssignmentAuditEvent eventType;

    @Enumerated(EnumType.STRING)
    @Column(name = "previous_status", length = 16)
    private RoleAssignmentStatus previousStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "resulting_status", length = 16)
    private RoleAssignmentStatus resultingStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "reason_code", nullable = false, length = 40)
    private RoleAssignmentReason reason;

    @Column(name = "reason_text", length = 500)
    private String reasonText;

    @Column(name = "change_summary", columnDefinition = "TEXT")
    private String changeSummary;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected RoleAssignmentAuditHistory() {
    }

    public RoleAssignmentAuditHistory(String sourceKey, String tenantId, RoleScopeType scopeType,
            StaffRole role, Long targetUserId, Long actorUserId, RoleAssignmentRequest request,
            RoleAssignmentAuditEvent eventType, RoleAssignmentStatus previousStatus,
            RoleAssignmentStatus resultingStatus, RoleAssignmentReason reason, String reasonText,
            Instant createdAt) {
        this(sourceKey, tenantId, scopeType, role, targetUserId, actorUserId, request, eventType,
                previousStatus, resultingStatus, reason, reasonText, null, createdAt);
    }

    public RoleAssignmentAuditHistory(String sourceKey, String tenantId, RoleScopeType scopeType,
            StaffRole role, Long targetUserId, Long actorUserId, RoleAssignmentRequest request,
            RoleAssignmentAuditEvent eventType, RoleAssignmentStatus previousStatus,
            RoleAssignmentStatus resultingStatus, RoleAssignmentReason reason, String reasonText,
            String changeSummary, Instant createdAt) {
        this.sourceKey = sourceKey;
        this.tenantId = tenantId;
        this.scopeType = scopeType;
        this.role = role;
        this.targetUserId = targetUserId;
        this.actorUserId = actorUserId;
        this.request = request;
        this.eventType = eventType;
        this.previousStatus = previousStatus;
        this.resultingStatus = resultingStatus;
        this.reason = reason;
        this.reasonText = reasonText;
        this.changeSummary = changeSummary;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public String getTenantId() {
        return tenantId;
    }

    public RoleScopeType getScopeType() {
        return scopeType;
    }

    public StaffRole getRole() {
        return role;
    }

    public Long getTargetUserId() {
        return targetUserId;
    }

    public Long getActorUserId() {
        return actorUserId;
    }

    public RoleAssignmentRequest getRequest() {
        return request;
    }

    public RoleAssignmentAuditEvent getEventType() {
        return eventType;
    }

    public RoleAssignmentStatus getPreviousStatus() {
        return previousStatus;
    }

    public RoleAssignmentStatus getResultingStatus() {
        return resultingStatus;
    }

    public RoleAssignmentReason getReason() {
        return reason;
    }

    public String getReasonText() {
        return reasonText;
    }

    public String getChangeSummary() {
        return changeSummary;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
