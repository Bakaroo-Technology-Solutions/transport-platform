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
@Table(name = "role_assignment_requests")
public class RoleAssignmentRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "request_key", nullable = false, unique = true, length = 160)
    private String requestKey;

    @Column(name = "tenant_id", length = 36)
    private String tenantId;

    @Enumerated(EnumType.STRING)
    @Column(name = "scope_type", nullable = false, length = 16)
    private RoleScopeType scopeType;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "role_id", nullable = false)
    private StaffRole role;

    @Column(name = "target_user_id", nullable = false)
    private Long targetUserId;

    @Column(name = "requester_user_id", nullable = false)
    private Long requesterUserId;

    @Column(name = "reviewer_user_id")
    private Long reviewerUserId;

    @Enumerated(EnumType.STRING)
    @Column(name = "requested_action", nullable = false, length = 16)
    private RoleAssignmentAction action;

    @Enumerated(EnumType.STRING)
    @Column(name = "request_status", nullable = false, length = 16)
    private RoleAssignmentRequestStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "reason_code", nullable = false, length = 40)
    private RoleAssignmentReason reason;

    @Column(name = "reason_text", length = 500)
    private String reasonText;

    @Column(name = "expected_role_version", nullable = false)
    private long expectedRoleVersion;

    @Column(name = "expected_target_security_version", nullable = false)
    private long expectedTargetSecurityVersion;

    @Column(name = "decision_reason", length = 500)
    private String decisionReason;

    @Column(name = "requested_at", nullable = false)
    private Instant requestedAt;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "pending_key", unique = true, length = 200)
    private String pendingKey;

    protected RoleAssignmentRequest() {
    }

    public RoleAssignmentRequest(String requestKey, String tenantId, RoleScopeType scopeType,
            StaffRole role, Long targetUserId, Long requesterUserId, RoleAssignmentAction action,
            RoleAssignmentReason reason, String reasonText, long targetSecurityVersion,
            String pendingKey, Instant now) {
        this.requestKey = requestKey;
        this.tenantId = tenantId;
        this.scopeType = scopeType;
        this.role = role;
        this.targetUserId = targetUserId;
        this.requesterUserId = requesterUserId;
        this.action = action;
        this.status = RoleAssignmentRequestStatus.PENDING;
        this.reason = reason;
        this.reasonText = reasonText;
        this.expectedRoleVersion = role.getVersion();
        this.expectedTargetSecurityVersion = targetSecurityVersion;
        this.requestedAt = now;
        this.updatedAt = now;
        this.pendingKey = pendingKey;
    }

    public boolean isPending() {
        return status == RoleAssignmentRequestStatus.PENDING;
    }

    public void decide(Long reviewerUserId, boolean approved, String decisionReason, Instant now) {
        this.reviewerUserId = reviewerUserId;
        this.status = approved ? RoleAssignmentRequestStatus.APPROVED : RoleAssignmentRequestStatus.REJECTED;
        this.decisionReason = decisionReason;
        this.reviewedAt = now;
        this.updatedAt = now;
        this.pendingKey = null;
    }

    public void cancel(String cancellationReason, Instant now) {
        this.status = RoleAssignmentRequestStatus.CANCELLED;
        this.decisionReason = cancellationReason;
        this.reviewedAt = now;
        this.updatedAt = now;
        this.pendingKey = null;
    }

    public Long getId() {
        return id;
    }

    public String getRequestKey() {
        return requestKey;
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

    public Long getRequesterUserId() {
        return requesterUserId;
    }

    public Long getReviewerUserId() {
        return reviewerUserId;
    }

    public RoleAssignmentAction getAction() {
        return action;
    }

    public RoleAssignmentRequestStatus getStatus() {
        return status;
    }

    public RoleAssignmentReason getReason() {
        return reason;
    }

    public String getReasonText() {
        return reasonText;
    }

    public long getExpectedRoleVersion() {
        return expectedRoleVersion;
    }

    public long getExpectedTargetSecurityVersion() {
        return expectedTargetSecurityVersion;
    }

    public Instant getRequestedAt() {
        return requestedAt;
    }

    public Instant getReviewedAt() {
        return reviewedAt;
    }
}
