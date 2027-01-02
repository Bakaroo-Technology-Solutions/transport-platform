package com.transportplatform.tms.features.role.domain;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

public interface StaffRoleRepository extends JpaRepository<StaffRole, Long> {

    Optional<StaffRole> findByRoleKey(String roleKey);

    Optional<StaffRole> findByTemplateKeyAndScopeTypeAndTenantId(
            String templateKey, RoleScopeType scopeType, String tenantId);

    boolean existsByTenantIdAndDisplayNameIgnoreCase(String tenantId, String displayName);

    boolean existsByTenantIdAndDisplayNameIgnoreCaseAndIdNot(String tenantId, String displayName, Long id);

    List<StaffRole> findByScopeTypeAndTenantIdIsNullOrderByDisplayNameAsc(RoleScopeType scopeType);

    List<StaffRole> findByScopeTypeAndTenantIdOrderByDisplayNameAsc(RoleScopeType scopeType, String tenantId);

    @EntityGraph(attributePaths = "permissions")
    @Query("""
            select role
            from StaffRole role
            where role.id = :roleId
              and role.scopeType = :scopeType
              and ((:tenantId is null and role.tenantId is null) or role.tenantId = :tenantId)
            """)
    Optional<StaffRole> findScopedWithPermissions(
            @Param("roleId") Long roleId,
            @Param("scopeType") RoleScopeType scopeType,
            @Param("tenantId") String tenantId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select role
            from StaffRole role
            where role.id = :roleId
              and role.scopeType = :scopeType
              and ((:tenantId is null and role.tenantId is null) or role.tenantId = :tenantId)
            """)
    Optional<StaffRole> lockScopedRole(
            @Param("roleId") Long roleId,
            @Param("scopeType") RoleScopeType scopeType,
            @Param("tenantId") String tenantId);

}
