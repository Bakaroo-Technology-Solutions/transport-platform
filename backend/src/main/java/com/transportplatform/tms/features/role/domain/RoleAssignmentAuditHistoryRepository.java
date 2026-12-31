package com.transportplatform.tms.features.role.domain;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RoleAssignmentAuditHistoryRepository extends JpaRepository<RoleAssignmentAuditHistory, Long> {

    List<RoleAssignmentAuditHistory> findByTargetUserIdOrderByCreatedAtDesc(Long targetUserId);

    List<RoleAssignmentAuditHistory> findByRole_IdOrderByCreatedAtDesc(Long roleId);
}
