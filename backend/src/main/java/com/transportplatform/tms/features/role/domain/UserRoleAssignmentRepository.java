package com.transportplatform.tms.features.role.domain;

import java.util.List;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRoleAssignmentRepository extends JpaRepository<UserRoleAssignment, Long> {

    Optional<UserRoleAssignment> findByUserIdAndRole_Id(Long userId, Long roleId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select assignment
            from UserRoleAssignment assignment
            where assignment.userId = :userId and assignment.role.id = :roleId
            """)
    Optional<UserRoleAssignment> lockByUserIdAndRoleId(
            @Param("userId") Long userId, @Param("roleId") Long roleId);

    List<UserRoleAssignment> findByUserId(Long userId);

    List<UserRoleAssignment> findByRole_IdAndStatusOrderByAssignedAtDesc(
            Long roleId, RoleAssignmentStatus status);

    @Query("""
            select distinct permission.permissionKey
            from UserRoleAssignment assignment
            join assignment.role role
            join role.permissions permission
            where assignment.userId = :userId
              and assignment.status = com.transportplatform.tms.features.role.domain.RoleAssignmentStatus.ACTIVE
              and role.active = true
              and permission.active = true
              and ((role.scopeType = com.transportplatform.tms.features.role.domain.RoleScopeType.PLATFORM
                    and role.tenantId is null and :tenantId is null)
                   or (role.scopeType = com.transportplatform.tms.features.role.domain.RoleScopeType.TENANT
                       and role.tenantId = :tenantId))
            """)
    List<String> findEffectivePermissionKeys(@Param("userId") Long userId, @Param("tenantId") String tenantId);

    @Query(value = """
            select permission_record.permission_key
            from user_role_assignments assignment
            join roles rbac_role on rbac_role.id = assignment.role_id
            join role_permissions grant_row on grant_row.role_id = rbac_role.id
            join permissions permission_record on permission_record.permission_key = grant_row.permission_key
            where assignment.user_id = :userId
              and assignment.assignment_status = 'ACTIVE'
              and rbac_role.active = true
              and permission_record.active = true
              and ((rbac_role.scope_type = 'PLATFORM' and rbac_role.tenant_id is null and :tenantId is null)
                   or (rbac_role.scope_type = 'TENANT' and rbac_role.tenant_id = :tenantId
                       and assignment.tenant_id = :tenantId))
            for update
            """, nativeQuery = true)
    List<String> lockEffectivePermissionKeys(
            @Param("userId") Long userId, @Param("tenantId") String tenantId);

    long countByRole_IdAndStatus(Long roleId, RoleAssignmentStatus status);
}
