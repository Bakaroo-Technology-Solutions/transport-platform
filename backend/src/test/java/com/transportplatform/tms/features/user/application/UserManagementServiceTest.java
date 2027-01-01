package com.transportplatform.tms.features.user.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.auth.domain.AppUser;
import com.transportplatform.tms.features.auth.domain.AppUserRepository;
import com.transportplatform.tms.features.auth.domain.RoleName;
import com.transportplatform.tms.features.auth.domain.UserStatus;
import com.transportplatform.tms.features.auth.application.AuthSessionService;
import com.transportplatform.tms.features.notification.application.NotificationEventService;
import com.transportplatform.tms.features.portalaccess.application.PortalAccessService;
import com.transportplatform.tms.features.role.application.StaffRbacService;
import com.transportplatform.tms.features.role.application.TransactionalStaffAuthorizationService;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import com.transportplatform.tms.features.tenant.domain.TenantRepository;
import com.transportplatform.tms.features.user.api.request.UserUpsertRequest;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class UserManagementServiceTest {
    @org.junit.jupiter.api.BeforeEach void injectPolicy() {
        org.springframework.test.util.ReflectionTestUtils.setField(userManagementService, "entitlements", org.mockito.Mockito.mock(com.transportplatform.tms.features.saas.application.TenantEntitlementService.class));
        org.mockito.Mockito.lenient().when(currentAuthenticatedUserService.requireCurrentUser())
                .thenReturn(companyAdmin());
        org.mockito.Mockito.lenient().when(transactionalAuthorization.requirePermission(
                org.mockito.ArgumentMatchers.any(TransportPermission.class)))
                .thenAnswer(invocation -> {
                    TransportPermission permission = invocation.getArgument(0);
                    AuthenticatedUser user = currentAuthenticatedUserService.requireCurrentUser();
                    if (user == null) {
                        user = companyAdmin();
                    }
                    if (!user.hasPermission(permission)) {
                        throw new ApiException(ErrorCode.FORBIDDEN,
                                org.springframework.http.HttpStatus.FORBIDDEN,
                                "The required permission is no longer assigned.");
                    }
                    return user;
                });
    }

    @Mock
    private AppUserRepository appUserRepository;

    @Mock
    private TenantRepository tenantRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private CurrentAuthenticatedUserService currentAuthenticatedUserService;

    @Mock
    private AuditLogService auditLogService;

    @Mock
    private NotificationEventService notificationEventService;

    @Mock
    private PortalAccessService portalAccessService;

    @Mock
    private StaffRbacService staffRbacService;

    @Mock
    private TransactionalStaffAuthorizationService transactionalAuthorization;

        @Mock
        private AuthSessionService authSessionService;

    @Mock
    private Clock clock;

    @InjectMocks
    private UserManagementService userManagementService;

    @Test
    void stalePrincipalCannotDeactivateCompanyUserAfterGrantRevocation() {
        org.mockito.Mockito.doThrow(new ApiException(ErrorCode.FORBIDDEN,
                org.springframework.http.HttpStatus.FORBIDDEN,
                "The required permission is no longer assigned."))
                .when(transactionalAuthorization).requirePermission(TransportPermission.USER_DEACTIVATE);

        assertThrows(ApiException.class, () -> userManagementService.deactivateCompanyUser(11L));

        org.mockito.Mockito.verifyNoInteractions(appUserRepository);
    }

    @Test
    void rejectsMixedMobileAndStaffRolesBeforeCreatingAnUnusableAccount() {
        when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(companyAdmin());
        for (Set<RoleName> roles : List.of(Set.of(RoleName.ROLE_DRIVER, RoleName.ROLE_RIDER), Set.of(RoleName.ROLE_GUARDIAN, RoleName.ROLE_TENANT_ADMIN))) {
            ApiException error = assertThrows(ApiException.class, () -> userManagementService.createCompanyUser(
                new UserUpsertRequest(null,"Taylor","User","mixed@example.com","secret123",UserStatus.ACTIVE,roles,null,null)));
            assertEquals("VALIDATION_FAILED", error.getErrorCode().name());
        }
        org.mockito.Mockito.verify(appUserRepository, org.mockito.Mockito.never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void reservedViewerRoleCannotCreateAnUnusableAccount() {
        when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(companyAdmin());
        ApiException error = assertThrows(ApiException.class, () -> userManagementService.createCompanyUser(
                new UserUpsertRequest(null, "Taylor", "Viewer", "viewer@example.com", "secret123",
                        UserStatus.ACTIVE, Set.of(RoleName.ROLE_VIEWER), null, null)));
        assertEquals("VALIDATION_FAILED", error.getErrorCode().name());
        org.mockito.Mockito.verify(appUserRepository, org.mockito.Mockito.never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void companyAdminCannotProbeOrModifyAnotherTenantUser() {
        when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(companyAdmin());
        when(appUserRepository.findByIdAndTenantId(99L, "tenant-123")).thenReturn(java.util.Optional.empty());
        ApiException error = assertThrows(ApiException.class, () -> userManagementService.getCompanyUser(99L));
        assertEquals("RESOURCE_NOT_FOUND", error.getErrorCode().name());
        org.mockito.Mockito.verify(appUserRepository, org.mockito.Mockito.never()).findById(org.mockito.ArgumentMatchers.anyLong());
    }

    @Test
    void staffRoleWithoutUserPermissionCannotReadCompanyUsers() {
        when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(new AuthenticatedUser(7L,
                "tenant-123", "admin@tenant.example", "Casey", "Jordan", "", true, true, false,
                List.of(new SimpleGrantedAuthority(RoleName.ROLE_TENANT_ADMIN.name()))));

        ApiException error = assertThrows(ApiException.class, () -> userManagementService.getCompanyUser(99L));

        assertEquals("FORBIDDEN", error.getErrorCode().name());
        org.mockito.Mockito.verify(appUserRepository, org.mockito.Mockito.never())
                .findByIdAndTenantId(org.mockito.ArgumentMatchers.anyLong(), org.mockito.ArgumentMatchers.anyString());
    }

    @Test
    void cannotSuspendTheLastActiveTenantAdministrator() {
        AppUser user = activeUser(); user.setRoles(Set.of(RoleName.ROLE_TENANT_ADMIN));
        when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(companyAdmin());
        when(appUserRepository.findByIdAndTenantId(user.getId(), user.getTenantId())).thenReturn(java.util.Optional.of(user));
        when(appUserRepository.lockActiveAdministrators(user.getTenantId(), RoleName.ROLE_TENANT_ADMIN, UserStatus.ACTIVE)).thenReturn(List.of(user));
        ApiException error = assertThrows(ApiException.class, () -> userManagementService.suspendCompanyUser(user.getId()));
        assertEquals("RESOURCE_CONFLICT", error.getErrorCode().name());
        org.mockito.Mockito.verify(appUserRepository, org.mockito.Mockito.never()).save(user);
    }

    @Test
    void evenPlatformAdministratorsCannotReparentAnExistingAccount() {
        AppUser user = activeUser();
        when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(new AuthenticatedUser(7L, null,
                "platform@example.test", "Platform", "Admin", "", true, true, false,
                List.of(new SimpleGrantedAuthority("PERMISSION_PLATFORM_USER_UPDATE"),
                        new SimpleGrantedAuthority("PERMISSION_PLATFORM_USER_ASSIGN_ROLE"))));
        when(appUserRepository.findById(user.getId())).thenReturn(java.util.Optional.of(user));
        when(tenantRepository.existsById("tenant-b")).thenReturn(true);
        ApiException error = assertThrows(ApiException.class, () -> userManagementService.updatePlatformUser(user.getId(),
                new UserUpsertRequest("tenant-b", "Taylor", "User", user.getEmail(), null, UserStatus.ACTIVE,
                        Set.of(RoleName.ROLE_TENANT_ADMIN), null, null)));
        assertEquals("RESOURCE_CONFLICT", error.getErrorCode().name());
        org.mockito.Mockito.verify(appUserRepository, org.mockito.Mockito.never()).save(user);
    }

    @Test
    void companyAdminCannotAssignPlatformRole() {
        when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(companyAdmin());

        ApiException exception = assertThrows(ApiException.class,
                () -> userManagementService.createCompanyUser(new UserUpsertRequest(
                        null,
                        "Taylor",
                        "Lee",
                        "taylor@example.com",
                        "secret123",
                        UserStatus.ACTIVE,
                        Set.of(RoleName.ROLE_PLATFORM_ADMIN),
                        null,
                        null)));

        assertEquals("FORBIDDEN", exception.getErrorCode().name());
    }

    @Test
    void companyUserCreationUsesCurrentTenantScope() {
        when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(companyAdmin());
        when(clock.instant()).thenReturn(Instant.parse("2025-01-01T00:00:00Z"));
        when(passwordEncoder.encode("secret123")).thenReturn("encoded-password");
        when(appUserRepository.save(org.mockito.ArgumentMatchers.any(AppUser.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        userManagementService.createCompanyUser(new UserUpsertRequest(
                "another-tenant",
                "Taylor",
                "Lee",
                "taylor@example.com",
                "secret123",
                UserStatus.ACTIVE,
                Set.of(RoleName.ROLE_TENANT_ADMIN),
                null,
                null));

        ArgumentCaptor<AppUser> userCaptor = ArgumentCaptor.forClass(AppUser.class);
        verify(appUserRepository).save(userCaptor.capture());
        assertEquals("tenant-123", userCaptor.getValue().getTenantId());
    }

    @Test
    void portalUserCreationRequiresOperationalIdentityLink() {
        when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(companyAdmin());
        when(clock.instant()).thenReturn(Instant.parse("2025-01-01T00:00:00Z"));
        when(passwordEncoder.encode("secret123")).thenReturn("encoded-password");
        when(appUserRepository.save(org.mockito.ArgumentMatchers.any(AppUser.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        ApiException exception = assertThrows(ApiException.class,
                () -> userManagementService.createCompanyUser(new UserUpsertRequest(
                        null,
                        "Taylor",
                        "Driver",
                        "driver@example.com",
                        "secret123",
                        UserStatus.ACTIVE,
                        Set.of(RoleName.ROLE_DRIVER),
                        null,
                        null)));

        assertEquals("VALIDATION_FAILED", exception.getErrorCode().name());
        assertEquals(
                "A portal identity must be selected for driver, rider, guardian, and organization users.",
                exception.getMessage());
    }

        @Test
        void tenantUserWithoutResetPermissionCannotResetPassword() {
                AppUser user = activeUser();
                when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(companyAdmin());
                assertThrows(ApiException.class, () -> userManagementService.resetCompanyUserPassword(user.getId(),
                                new com.transportplatform.tms.features.user.api.request.AdminResetPasswordRequest("new-password")));
                org.mockito.Mockito.verifyNoInteractions(authSessionService, appUserRepository);
        }

            @Test
            void tenantPasswordResetPermissionAllowsOnlyAnInTenantTarget() {
                    AppUser user = activeUser();
                    when(currentAuthenticatedUserService.requireCurrentUser())
                                    .thenReturn(companyUserWithAuthorities("PERMISSION_USER_RESET_PASSWORD"));
                    when(appUserRepository.findByIdAndTenantId(user.getId(), user.getTenantId()))
                                    .thenReturn(java.util.Optional.of(user));
                    when(clock.instant()).thenReturn(Instant.parse("2026-01-01T00:00:00Z"));
                    when(passwordEncoder.encode("new-password")).thenReturn("encoded-password");
                    when(appUserRepository.save(user)).thenReturn(user);

                    userManagementService.resetCompanyUserPassword(user.getId(),
                                    new com.transportplatform.tms.features.user.api.request.AdminResetPasswordRequest(
                                                    "new-password"));

                    verify(appUserRepository).findByIdAndTenantId(user.getId(), "tenant-123");
                    verify(appUserRepository).save(user);
                    verify(authSessionService).revokeAllForUser(user.getId());
            }

            @Test
            void tenantUserUpdatePermissionCannotResetPasswords() {
                    when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(companyAdmin());

                    ApiException error = assertThrows(ApiException.class,
                                    () -> userManagementService.resetCompanyUserPassword(11L,
                                                    new com.transportplatform.tms.features.user.api.request.AdminResetPasswordRequest(
                                                                    "new-password")));

                    assertEquals("FORBIDDEN", error.getErrorCode().name());
                    org.mockito.Mockito.verifyNoInteractions(appUserRepository);
            }

            @Test
            void platformPasswordResetPermissionAllowsAPlatformUser() {
                    AppUser user = platformUser();
                    when(currentAuthenticatedUserService.requireCurrentUser())
                                    .thenReturn(platformUserWithAuthorities("PERMISSION_PLATFORM_USER_RESET_PASSWORD"));
                    when(appUserRepository.findById(user.getId())).thenReturn(java.util.Optional.of(user));
                    when(clock.instant()).thenReturn(Instant.parse("2026-01-01T00:00:00Z"));
                    when(passwordEncoder.encode("new-password")).thenReturn("encoded-password");
                    when(appUserRepository.save(user)).thenReturn(user);

                    userManagementService.resetPlatformUserPassword(user.getId(),
                                    new com.transportplatform.tms.features.user.api.request.AdminResetPasswordRequest(
                                                    "new-password"));

                    verify(appUserRepository).findById(user.getId());
                    verify(appUserRepository).save(user);
                    verify(authSessionService).revokeAllForUser(user.getId());
            }

            @Test
            void tenantPermissionCannotResetPlatformUsers() {
                    when(currentAuthenticatedUserService.requireCurrentUser())
                                    .thenReturn(companyUserWithAuthorities("PERMISSION_USER_RESET_PASSWORD"));

                    ApiException error = assertThrows(ApiException.class,
                                    () -> userManagementService.resetPlatformUserPassword(11L,
                                                    new com.transportplatform.tms.features.user.api.request.AdminResetPasswordRequest(
                                                                    "new-password")));

                    assertEquals("FORBIDDEN", error.getErrorCode().name());
                    org.mockito.Mockito.verifyNoInteractions(appUserRepository);
            }

            @Test
            void tenantDeactivationPermissionDeactivatesOnlyAnInTenantUser() {
                    AppUser user = activeUser();
                    when(currentAuthenticatedUserService.requireCurrentUser())
                                    .thenReturn(companyUserWithAuthorities("PERMISSION_USER_DEACTIVATE"));
                    when(appUserRepository.findByIdAndTenantId(user.getId(), user.getTenantId()))
                                    .thenReturn(java.util.Optional.of(user));
                    when(appUserRepository.save(user)).thenReturn(user);

                    userManagementService.deactivateCompanyUser(user.getId());

                    assertEquals(UserStatus.DEACTIVATED, user.getStatus());
                    verify(appUserRepository).findByIdAndTenantId(user.getId(), "tenant-123");
                    verify(authSessionService).revokeAllForUser(user.getId());
            }

            @Test
            void tenantUserUpdatePermissionCannotDeactivateUsers() {
                    when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(companyAdmin());

                    ApiException error = assertThrows(ApiException.class,
                                    () -> userManagementService.deactivateCompanyUser(11L));

                    assertEquals("FORBIDDEN", error.getErrorCode().name());
                    org.mockito.Mockito.verifyNoInteractions(appUserRepository);
            }

            @Test
            void tenantUserUpdatePermissionCannotDeactivateThroughUserUpdate() {
                    AppUser user = activeUser();
                    when(currentAuthenticatedUserService.requireCurrentUser())
                                    .thenReturn(companyUserWithAuthorities("PERMISSION_USER_UPDATE"));
                    when(appUserRepository.findByIdAndTenantId(user.getId(), user.getTenantId()))
                                    .thenReturn(java.util.Optional.of(user));

                    ApiException error = assertThrows(ApiException.class,
                                    () -> userManagementService.updateCompanyUser(user.getId(),
                                                    new UserUpsertRequest(null, "Taylor", "User", user.getEmail(), null,
                                                                    UserStatus.DEACTIVATED, Set.of(), null, null)));

                    assertEquals("FORBIDDEN", error.getErrorCode().name());
                    org.mockito.Mockito.verify(appUserRepository, org.mockito.Mockito.never()).save(user);
            }

            @Test
            void platformDeactivationPermissionDeactivatesPlatformUser() {
                    AppUser user = platformUser();
                    when(currentAuthenticatedUserService.requireCurrentUser())
                                    .thenReturn(platformUserWithAuthorities("PERMISSION_PLATFORM_USER_DEACTIVATE"));
                    when(appUserRepository.findById(user.getId())).thenReturn(java.util.Optional.of(user));
                    when(appUserRepository.save(user)).thenReturn(user);

                    userManagementService.deactivatePlatformUser(user.getId());

                    assertEquals(UserStatus.DEACTIVATED, user.getStatus());
                    verify(appUserRepository).findById(user.getId());
                    verify(authSessionService).revokeAllForUser(user.getId());
            }

            @Test
            void platformUserUpdatePermissionCannotDeactivateThroughUserUpdate() {
                    AppUser user = platformUser();
                    when(currentAuthenticatedUserService.requireCurrentUser())
                                    .thenReturn(platformUserWithAuthorities("PERMISSION_PLATFORM_USER_UPDATE"));
                    when(appUserRepository.findById(user.getId())).thenReturn(java.util.Optional.of(user));

                    ApiException error = assertThrows(ApiException.class,
                                    () -> userManagementService.updatePlatformUser(user.getId(),
                                                    new UserUpsertRequest(null, "Taylor", "User", user.getEmail(), null,
                                                                    UserStatus.DEACTIVATED, Set.of(), null, null)));

                    assertEquals("FORBIDDEN", error.getErrorCode().name());
                    org.mockito.Mockito.verify(appUserRepository, org.mockito.Mockito.never()).save(user);
            }

        @Test
        void suspensionRevokesAllRefreshSessions() {
                AppUser user = activeUser();
                when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(companyAdmin());
                when(appUserRepository.findByIdAndTenantId(user.getId(), user.getTenantId())).thenReturn(java.util.Optional.of(user));
                when(appUserRepository.save(user)).thenReturn(user);

                userManagementService.suspendCompanyUser(user.getId());

                verify(authSessionService).revokeAllForUser(user.getId());
        }

        @Test
        void roleChangeRevokesAllRefreshSessions() {
                AppUser user = activeUser();
                user.setRoles(Set.of(RoleName.ROLE_DISPATCHER));
                when(currentAuthenticatedUserService.requireCurrentUser()).thenReturn(companyAdmin());
                when(appUserRepository.findByIdAndTenantId(user.getId(), user.getTenantId())).thenReturn(java.util.Optional.of(user));
                when(appUserRepository.existsByEmailIgnoreCaseAndIdNot(user.getEmail(), user.getId())).thenReturn(false);
                when(appUserRepository.save(user)).thenReturn(user);

                userManagementService.updateCompanyUser(user.getId(), new UserUpsertRequest(
                                null,
                                "Taylor",
                                "Driver",
                                user.getEmail(),
                                null,
                                UserStatus.ACTIVE,
                                Set.of(RoleName.ROLE_TENANT_ADMIN),
                                null,
                                null));

                verify(authSessionService).revokeAllForUser(user.getId());
        }

        private AppUser activeUser() {
                AppUser user = new AppUser();
                user.setTenantId("tenant-123");
                user.setEmail("driver@example.com");
                user.setPasswordHash("old-password-hash");
                user.setStatus(UserStatus.ACTIVE);
                org.springframework.test.util.ReflectionTestUtils.setField(user, "id", 11L);
                return user;
        }

        private AppUser platformUser() {
                AppUser user = new AppUser();
                user.setTenantId(null);
                user.setEmail("platform-user@example.test");
                user.setPasswordHash("old-password-hash");
                user.setStatus(UserStatus.ACTIVE);
                org.springframework.test.util.ReflectionTestUtils.setField(user, "id", 12L);
                return user;
        }

    private AuthenticatedUser companyAdmin() {
        return new AuthenticatedUser(
                7L,
                "tenant-123",
                "admin@tenant.example",
                "Casey",
                "Jordan",
                "password",
                true,
                true,
                false,
                List.of(
                        new SimpleGrantedAuthority("PERMISSION_USER_VIEW"),
                        new SimpleGrantedAuthority("PERMISSION_USER_CREATE"),
                        new SimpleGrantedAuthority("PERMISSION_USER_UPDATE"),
                        new SimpleGrantedAuthority("PERMISSION_USER_SUSPEND"),
                        new SimpleGrantedAuthority("PERMISSION_USER_REACTIVATE"),
                        new SimpleGrantedAuthority("PERMISSION_USER_ASSIGN_ROLE")));
    }

        private AuthenticatedUser companyUserWithAuthorities(String... authorityNames) {
                return new AuthenticatedUser(
                                7L,
                                "tenant-123",
                                "admin@tenant.example",
                                "Casey",
                                "Jordan",
                                "password",
                                true,
                                true,
                                false,
                                java.util.Arrays.stream(authorityNames)
                                                .map(SimpleGrantedAuthority::new)
                                                .toList());
        }

        private AuthenticatedUser platformUserWithAuthorities(String... authorityNames) {
                return new AuthenticatedUser(
                                1L,
                                null,
                                "platform-admin@example.test",
                                "Platform",
                                "Admin",
                                "password",
                                true,
                                true,
                                false,
                                java.util.Arrays.stream(authorityNames)
                                                .map(SimpleGrantedAuthority::new)
                                                .toList());
        }
}
