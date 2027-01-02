package com.transportplatform.tms.features.role.domain;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RoleAssignmentRequestRepository extends JpaRepository<RoleAssignmentRequest, Long> {

    Optional<RoleAssignmentRequest> findByRequestKey(String requestKey);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select request from RoleAssignmentRequest request where request.id = :requestId")
    Optional<RoleAssignmentRequest> lockById(@Param("requestId") Long requestId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select request from RoleAssignmentRequest request where request.requestKey = :requestKey")
    Optional<RoleAssignmentRequest> lockByRequestKey(@Param("requestKey") String requestKey);

    List<RoleAssignmentRequest> findByScopeTypeAndTenantIdAndStatusOrderByRequestedAtAsc(
            RoleScopeType scopeType, String tenantId, RoleAssignmentRequestStatus status);

    List<RoleAssignmentRequest> findByScopeTypeAndTenantIdAndStatusAndTargetUserIdOrderByRequestedAtAsc(
            RoleScopeType scopeType, String tenantId, RoleAssignmentRequestStatus status, Long targetUserId);
}
