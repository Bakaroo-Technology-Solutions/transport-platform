package com.transportplatform.tms.features.auth.domain;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AppUserRepository extends JpaRepository<AppUser, Long>, JpaSpecificationExecutor<AppUser> {

        @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
        @Query("""
                        select distinct user
                        from AppUser user
                        left join fetch user.roles
                        where user.id = :userId
                        """)
        Optional<AppUser> lockByIdWithRoles(@Param("userId") Long userId);

        @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
        Optional<AppUser> findByEmailVerificationTokenHash(String tokenHash);

        @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
        Optional<AppUser> findByEmailIgnoreCase(String email);

        @Query("""
                        select distinct user
                        from AppUser user
                        left join fetch user.roles
                        where lower(user.email) = lower(:email)
                        """)
        Optional<AppUser> findForAuthenticationByEmail(@Param("email") String email);

        @Query("""
                        select user
                        from AppUser user
                        where lower(user.email) = lower(:email)
                            and ((:tenantId is null and user.tenantId is null) or user.tenantId = :tenantId)
                        """)
        Optional<AppUser> findForAuthentication(@Param("tenantId") String tenantId, @Param("email") String email);

        @Query("""
                        select count(user) > 0
                        from AppUser user
                        where lower(user.email) = lower(:email)
                        """)
        boolean existsByEmailIgnoreCase(@Param("email") String email);

        @Query("""
                        select count(user) > 0
                        from AppUser user
                        where lower(user.email) = lower(:email)
                        and user.id <> :userId
                        """)
        boolean existsByEmailIgnoreCaseAndIdNot(@Param("email") String email, @Param("userId") Long userId);

        @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
        @Query("select u from AppUser u where ((:tenantId is null and u.tenantId is null) or u.tenantId = :tenantId) "
                + "and :role member of u.roles and u.status = :status order by u.id")
        List<AppUser> lockActiveAdministrators(@Param("tenantId") String tenantId,
                @Param("role") RoleName role, @Param("status") UserStatus status);

        Optional<AppUser> findByIdAndTenantId(Long id, String tenantId);

        @Query("""
                        select user
                        from AppUser user
                        where user.passwordResetTokenHash = :tokenHash
                        """)
        @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
        Optional<AppUser> findByPasswordResetTokenHash(@Param("tokenHash") String tokenHash);

        @org.springframework.data.jpa.repository.Modifying
        @Query("update AppUser u set u.mfaLastCounter=:counter where u.id=:id and u.mfaSecret=:secret and u.mfaLastCounter<:counter")
        int consumeMfaCounter(@Param("id") Long id, @Param("secret") String secret, @Param("counter") long counter);

        @org.springframework.data.jpa.repository.Modifying
        @Query("update AppUser u set u.mfaRecoveryHashes=:remaining where u.id=:id and u.mfaSecret=:secret and u.mfaRecoveryHashes=:previous")
        int consumeMfaRecovery(@Param("id") Long id, @Param("secret") String secret,
                @Param("previous") String previous, @Param("remaining") String remaining);

        List<AppUser> findAllByTenantId(String tenantId);

        long countByStatus(UserStatus status);

        long countByTenantId(String tenantId);

        long countByTenantIdAndStatus(String tenantId, UserStatus status);

        @Query("""
                        select count(user)
                        from AppUser user
                        where user.status = :status
                            and ((:tenantId is null and user.tenantId is null) or user.tenantId = :tenantId)
                        """)
        long countByStatusAndTenantScope(@Param("status") UserStatus status, @Param("tenantId") String tenantId);

        @Query("""
                        select count(distinct user)
                        from AppUser user join user.roles role
                        where role = :role
                        """)
        long countByRole(@Param("role") RoleName role);

        @Query("""
                        select count(distinct user)
                        from AppUser user join user.roles role
                        where role = :role
                        and user.tenantId = :tenantId
                        """)
        long countByRoleAndTenantScope(@Param("role") RoleName role, @Param("tenantId") String tenantId);

        @Query("""
                        select count(distinct user)
                        from AppUser user join user.roles role
                        where role = :role
                        and user.tenantId = :tenantId
                        and user.status = :status
                        """)
        long countByRoleAndTenantScopeAndStatus(@Param("role") RoleName role,
                        @Param("tenantId") String tenantId,
                        @Param("status") UserStatus status);
}
