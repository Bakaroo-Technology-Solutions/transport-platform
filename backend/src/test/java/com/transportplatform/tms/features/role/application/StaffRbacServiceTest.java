package com.transportplatform.tms.features.role.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.auth.application.AuthSessionService;
import com.transportplatform.tms.features.auth.domain.AppUser;
import com.transportplatform.tms.features.auth.domain.AppUserRepository;
import com.transportplatform.tms.features.auth.domain.RoleName;
import com.transportplatform.tms.features.auth.domain.UserStatus;
import com.transportplatform.tms.features.role.api.request.RoleAssignmentChangeRequest;
import com.transportplatform.tms.features.role.api.request.RoleAssignmentCancellationRequest;
import com.transportplatform.tms.features.role.api.request.UpdateStaffRoleRequest;
import com.transportplatform.tms.features.role.domain.PermissionRecord;
import com.transportplatform.tms.features.role.domain.PermissionRecordRepository;
import com.transportplatform.tms.features.role.domain.RoleAssignmentReason;
import com.transportplatform.tms.features.role.domain.RoleAssignmentAction;
import com.transportplatform.tms.features.role.domain.RoleAssignmentRequest;
import com.transportplatform.tms.features.role.domain.RoleAssignmentRequestRepository;
import com.transportplatform.tms.features.role.domain.RoleAssignmentStatus;
import com.transportplatform.tms.features.role.domain.RoleScopeType;
import com.transportplatform.tms.features.role.domain.StaffRole;
import com.transportplatform.tms.features.role.domain.StaffRoleRepository;
import com.transportplatform.tms.features.role.domain.UserRoleAssignment;
import com.transportplatform.tms.features.role.domain.UserRoleAssignmentRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
class StaffRbacServiceTest {

    @Mock private StaffRoleRepository roleRepository;
    @Mock private PermissionRecordRepository permissionRepository;
    @Mock private UserRoleAssignmentRepository assignmentRepository;
    @Mock private RoleAssignmentRequestRepository requestRepository;
    @Mock private com.transportplatform.tms.features.role.domain.RoleAssignmentAuditHistoryRepository auditRepository;
    @Mock private AppUserRepository appUserRepository;
    @Mock private CurrentAuthenticatedUserService currentUserService;
    @Mock private TransactionalStaffAuthorizationService transactionalAuthorizationService;
    @Mock private RbacCatalogBootstrapService catalogBootstrapService;
    @Mock private AuthSessionService authSessionService;

    private StaffRbacService service;

    @BeforeEach
    void setUp() {
        service = new StaffRbacService(roleRepository, permissionRepository, assignmentRepository,
                requestRepository, auditRepository, appUserRepository, currentUserService,
                transactionalAuthorizationService, catalogBootstrapService, authSessionService, Clock.fixed(
                        Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC));
        lenient().when(transactionalAuthorizationService.requirePermission(any()))
                .thenAnswer(invocation -> currentUserService.requireCurrentUser());
    }

    @Test
    void tenantRoleLookupUsesTheAuthenticatedTenantAndPermission() {
        when(currentUserService.requireCurrentUser()).thenReturn(actor(
                1L, "tenant-a", "PERMISSION_ROLE_VIEW"));

        assertThat(service.listTenantRoles()).isEmpty();
        verify(roleRepository).findByScopeTypeAndTenantIdOrderByDisplayNameAsc(
                RoleScopeType.TENANT, "tenant-a");
    }

    @Test
    void tenantUserRoleLookupReturnsActiveRolesFromTheAuthenticatedTenant() {
        when(currentUserService.requireCurrentUser()).thenReturn(actor(
                1L, "tenant-a", "PERMISSION_ROLE_VIEW"));
        AppUser target = user(2L, "tenant-a", Set.of());
        StaffRole role = tenantRole(10L, "tenant-a", null, false, Set.of());
        UserRoleAssignment assignment = new UserRoleAssignment(
                2L, role, "tenant-a", RoleScopeType.TENANT, RoleAssignmentReason.NEW_EMPLOYEE,
                null, 1L, Instant.parse("2026-01-01T00:00:00Z"));
        when(appUserRepository.findByIdAndTenantId(2L, "tenant-a")).thenReturn(Optional.of(target));
        when(assignmentRepository.findByUserId(2L)).thenReturn(List.of(assignment));

        assertThat(service.tenantUserRoles(2L))
                .extracting(com.transportplatform.tms.features.role.api.response.StaffRoleResponse::id)
                .containsExactly(10L);
    }

    @Test
    void tenantUserPendingRequestsAreScopedToTheTargetUserAndTenant() {
        when(currentUserService.requireCurrentUser()).thenReturn(actor(
                1L, "tenant-a", "PERMISSION_ROLE_VIEW"));
        AppUser target = user(2L, "tenant-a", Set.of());
        StaffRole role = tenantRole(10L, "tenant-a", null, false, Set.of());
        RoleAssignmentRequest request = new RoleAssignmentRequest(
                "request-key", "tenant-a", RoleScopeType.TENANT, role, 2L, 1L,
                RoleAssignmentAction.ASSIGN, RoleAssignmentReason.TEMPORARY_ACCESS,
                "Coverage", 0L, "pending-key", Instant.parse("2026-01-01T00:00:00Z"));
        when(appUserRepository.findByIdAndTenantId(2L, "tenant-a")).thenReturn(Optional.of(target));
        when(requestRepository.findByScopeTypeAndTenantIdAndStatusAndTargetUserIdOrderByRequestedAtAsc(
                RoleScopeType.TENANT, "tenant-a", com.transportplatform.tms.features.role.domain.RoleAssignmentRequestStatus.PENDING,
                2L)).thenReturn(List.of(request));

        assertThat(service.tenantUserPendingRequests(2L))
                .extracting(com.transportplatform.tms.features.role.api.response.RoleAssignmentRequestResponse::requestKey)
                .containsExactly("request-key");
    }

    @Test
    void tenantAdministratorCannotAssignAcrossTenantBoundary() {
        AuthenticatedUser actor = actor(1L, "tenant-a", "PERMISSION_ROLE_ASSIGN");
        StaffRole role = tenantRole(10L, "tenant-a", "ROLE_DISPATCHER", false, Set.of());
        AppUser target = user(2L, "tenant-b", Set.of());
        when(currentUserService.requireCurrentUser()).thenReturn(actor);
        when(roleRepository.lockScopedRole(10L, RoleScopeType.TENANT, "tenant-a"))
                .thenReturn(Optional.of(role));
        when(appUserRepository.lockByIdWithRoles(2L)).thenReturn(Optional.of(target));

        assertThatThrownBy(() -> service.assignTenantRole(10L, 2L,
                new RoleAssignmentChangeRequest(RoleAssignmentReason.RESPONSIBILITY_CHANGE, null)))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("outside the current tenant");
        verify(assignmentRepository, never()).save(any());
    }

    @Test
    void portalIdentityCannotReceiveConfigurableStaffRole() {
        AuthenticatedUser actor = actor(1L, "tenant-a", "PERMISSION_ROLE_ASSIGN");
        StaffRole role = tenantRole(10L, "tenant-a", "ROLE_DISPATCHER", false, Set.of());
        AppUser target = user(2L, "tenant-a", Set.of(RoleName.ROLE_ORGANIZATION_USER));
        when(currentUserService.requireCurrentUser()).thenReturn(actor);
        when(roleRepository.lockScopedRole(10L, RoleScopeType.TENANT, "tenant-a"))
                .thenReturn(Optional.of(role));
        when(appUserRepository.lockByIdWithRoles(2L)).thenReturn(Optional.of(target));

        assertThatThrownBy(() -> service.assignTenantRole(10L, 2L,
                new RoleAssignmentChangeRequest(RoleAssignmentReason.RESPONSIBILITY_CHANGE, null)))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("Portal identity accounts");
    }

    @Test
    void sensitiveRoleAssignmentCreatesAnIndependentApprovalRequest() {
        AuthenticatedUser actor = actor(1L, "tenant-a", "PERMISSION_ROLE_ASSIGN");
        PermissionRecord sensitivePermission = new PermissionRecord(
                "INVOICE_VOID", "INVOICES", "VOID", "Void invoice", "FINANCIAL|APPROVAL",
                Instant.parse("2026-01-01T00:00:00Z"));
        StaffRole role = tenantRole(10L, "tenant-a", null, false, Set.of(sensitivePermission));
        AppUser target = user(2L, "tenant-a", Set.of());
        when(currentUserService.requireCurrentUser()).thenReturn(actor);
        when(roleRepository.lockScopedRole(10L, RoleScopeType.TENANT, "tenant-a"))
                .thenReturn(Optional.of(role));
        when(appUserRepository.lockByIdWithRoles(2L)).thenReturn(Optional.of(target));
        when(requestRepository.saveAndFlush(any(RoleAssignmentRequest.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var result = service.assignTenantRole(10L, 2L,
                new RoleAssignmentChangeRequest(RoleAssignmentReason.RESPONSIBILITY_CHANGE, "Coverage change"));

        assertThat(result.approvalRequired()).isTrue();
        assertThat(result.requestKey()).isNotBlank();
        verify(assignmentRepository, never()).save(any());
        verify(requestRepository).saveAndFlush(any(RoleAssignmentRequest.class));
    }

    @Test
    void legacyRoleUpdateCannotBypassSensitiveAssignmentApproval() {
        PermissionRecord sensitivePermission = new PermissionRecord(
                "ROLE_APPROVE_ASSIGNMENT", "ROLE_MANAGEMENT", "APPROVE_ASSIGNMENT",
                "Approve assignments", "ADMINISTRATIVE|APPROVAL",
                Instant.parse("2026-01-01T00:00:00Z"));
        StaffRole role = tenantRole(10L, "tenant-a", "ROLE_TENANT_ADMIN", true, Set.of(sensitivePermission));
        AppUser target = user(2L, "tenant-a", Set.of(RoleName.ROLE_TENANT_ADMIN));
        when(currentUserService.requireCurrentUser()).thenReturn(actor(
                1L, "tenant-a", "PERMISSION_ROLE_ASSIGN"));
        when(catalogBootstrapService.systemRolesFor("tenant-a")).thenReturn(Map.of(RoleName.ROLE_TENANT_ADMIN, role));

        assertThatThrownBy(() -> service.synchronizeLegacyRoles(
                target, 1L, RoleAssignmentReason.JOB_ROLE_CHANGE))
                .isInstanceOf(com.transportplatform.tms.common.exception.ApiException.class)
                .hasMessageContaining("role-assignment request workflow");
        verify(catalogBootstrapService, never()).synchronizeLegacyAssignments(
                any(AppUser.class), any(), any());
    }

    @Test
    void revocationCannotRemoveTheLastActiveTenantAdministrator() {
        AuthenticatedUser actor = actor(1L, "tenant-a", "PERMISSION_ROLE_ASSIGN");
        StaffRole role = tenantRole(10L, "tenant-a", "ROLE_TENANT_ADMIN", true, Set.of());
        AppUser target = user(2L, "tenant-a", Set.of(RoleName.ROLE_TENANT_ADMIN));
        UserRoleAssignment assignment = new UserRoleAssignment(
                2L, role, "tenant-a", RoleScopeType.TENANT, RoleAssignmentReason.NEW_EMPLOYEE,
                null, 1L, Instant.parse("2026-01-01T00:00:00Z"));
        when(currentUserService.requireCurrentUser()).thenReturn(actor);
        when(roleRepository.lockScopedRole(10L, RoleScopeType.TENANT, "tenant-a"))
                .thenReturn(Optional.of(role));
        when(appUserRepository.lockByIdWithRoles(2L)).thenReturn(Optional.of(target));
        when(assignmentRepository.lockByUserIdAndRoleId(2L, 10L)).thenReturn(Optional.of(assignment));
        when(appUserRepository.lockActiveAdministrators("tenant-a", RoleName.ROLE_TENANT_ADMIN, UserStatus.ACTIVE))
                .thenReturn(List.of(target));

        assertThatThrownBy(() -> service.revokeTenantRole(10L, 2L,
                new RoleAssignmentChangeRequest(RoleAssignmentReason.RESPONSIBILITY_CHANGE, null)))
                .isInstanceOf(com.transportplatform.tms.common.exception.ApiException.class)
                .hasMessageContaining("last active administrator");
        verify(assignmentRepository, never()).save(any());
    }

    @Test
    void userCannotAssignRoleToThemself() {
        AuthenticatedUser actor = actor(1L, "tenant-a", "PERMISSION_ROLE_ASSIGN");
        StaffRole role = tenantRole(10L, "tenant-a", null, false, Set.of());
        when(currentUserService.requireCurrentUser()).thenReturn(actor);
        when(roleRepository.lockScopedRole(10L, RoleScopeType.TENANT, "tenant-a"))
                .thenReturn(Optional.of(role));

        assertThatThrownBy(() -> service.assignTenantRole(10L, 1L,
                new RoleAssignmentChangeRequest(RoleAssignmentReason.JOB_ROLE_CHANGE, null)))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("cannot assign a role to themselves");
        verify(appUserRepository, never()).lockByIdWithRoles(any());
        verify(assignmentRepository, never()).save(any());
    }

    @Test
    void customRoleUpdatePersistsDefinitionAndInvalidatesActiveAssignees() {
        AuthenticatedUser actor = actor(1L, "tenant-a", "PERMISSION_ROLE_UPDATE");
        StaffRole role = tenantRole(10L, "tenant-a", null, false, Set.of());
        PermissionRecord permission = new PermissionRecord(
                "RIDE_VIEW", "RIDES", "VIEW", "View rides", "STANDARD",
                Instant.parse("2026-01-01T00:00:00Z"));
        when(currentUserService.requireCurrentUser()).thenReturn(actor);
        when(roleRepository.lockScopedRole(10L, RoleScopeType.TENANT, "tenant-a"))
                .thenReturn(Optional.of(role));
        when(permissionRepository.findAllById(Set.of("RIDE_VIEW"))).thenReturn(List.of(permission));
        when(roleRepository.saveAndFlush(role)).thenReturn(role);
        when(assignmentRepository.findByRole_IdAndStatusOrderByAssignedAtDesc(
                10L, RoleAssignmentStatus.ACTIVE)).thenReturn(List.of());

        var result = service.updateTenantRole(10L,
                new UpdateStaffRoleRequest("Updated Role", "Updated role description",
                        Set.of("RIDE_VIEW"), role.getVersion()));

        assertThat(result.name()).isEqualTo("Updated Role");
        assertThat(result.permissionKeys()).containsExactly("RIDE_VIEW");
        verify(roleRepository).saveAndFlush(role);
    }

    @Test
    void customRoleUpdateCannotAddSensitivePermissionsForActiveAssignees() {
        AuthenticatedUser actor = actor(1L, "tenant-a", "PERMISSION_ROLE_UPDATE");
        StaffRole role = tenantRole(10L, "tenant-a", null, false, Set.of());
        PermissionRecord permission = new PermissionRecord(
                "PAYMENT_VOID", "PAYMENTS", "VOID", "Void payment", "FINANCIAL|APPROVAL",
                Instant.parse("2026-01-01T00:00:00Z"));
        when(currentUserService.requireCurrentUser()).thenReturn(actor);
        when(roleRepository.lockScopedRole(10L, RoleScopeType.TENANT, "tenant-a"))
                .thenReturn(Optional.of(role));
        when(permissionRepository.findAllById(Set.of("PAYMENT_VOID"))).thenReturn(List.of(permission));
        when(assignmentRepository.countByRole_IdAndStatus(10L, RoleAssignmentStatus.ACTIVE)).thenReturn(1L);

        assertThatThrownBy(() -> service.updateTenantRole(10L,
                new UpdateStaffRoleRequest("Finance Role", "Sensitive role",
                        Set.of("PAYMENT_VOID"), role.getVersion())))
                .isInstanceOf(com.transportplatform.tms.common.exception.ApiException.class)
                .hasMessageContaining("Sensitive permissions cannot be added");
        verify(roleRepository, never()).saveAndFlush(any());
    }

    @Test
    void assignmentRequesterCanCancelOnlyTheirPendingRequest() {
        AuthenticatedUser actor = actor(1L, "tenant-a", "PERMISSION_ROLE_ASSIGN");
        StaffRole role = tenantRole(10L, "tenant-a", null, false, Set.of());
        RoleAssignmentRequest request = new RoleAssignmentRequest(
                "request-key", "tenant-a", RoleScopeType.TENANT, role, 2L, 1L,
                RoleAssignmentAction.ASSIGN, RoleAssignmentReason.TEMPORARY_ACCESS,
                "Coverage", 0L, "pending-key", Instant.parse("2026-01-01T00:00:00Z"));
        when(currentUserService.requireCurrentUser()).thenReturn(actor);
        when(requestRepository.lockByRequestKey("request-key")).thenReturn(Optional.of(request));

        var result = service.cancelRequest("request-key",
                new RoleAssignmentCancellationRequest("No longer needed"));

        assertThat(result.status().name()).isEqualTo("CANCELLED");
        verify(requestRepository).save(request);
        verify(auditRepository).save(any());
    }

    private AuthenticatedUser actor(Long id, String tenantId, String permission) {
        return new AuthenticatedUser(id, tenantId, "admin@example.test", "Test", "Admin", "",
                true, true, false, List.of(new SimpleGrantedAuthority(permission)));
    }

    private AppUser user(Long id, String tenantId, Set<RoleName> roles) {
        AppUser user = new AppUser();
        ReflectionTestUtils.setField(user, "id", id);
        user.setTenantId(tenantId);
        user.setEmail("user-" + id + "@example.test");
        user.setStatus(UserStatus.ACTIVE);
        user.setRoles(roles);
        return user;
    }

    private StaffRole tenantRole(Long id, String tenantId, String templateKey, boolean systemRole,
            Set<PermissionRecord> permissions) {
        StaffRole role = new StaffRole("tenant:" + tenantId + ":" + id, templateKey, tenantId,
                RoleScopeType.TENANT, "Test Role", "Test role description", systemRole,
                true, true, "TEST", Instant.parse("2026-01-01T00:00:00Z"));
        ReflectionTestUtils.setField(role, "id", id);
        role.replacePermissions(permissions, "TEST", Instant.parse("2026-01-01T00:00:00Z"));
        return role;
    }
}
