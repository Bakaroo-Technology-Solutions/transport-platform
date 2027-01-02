package com.transportplatform.tms.features.role.application;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.auth.application.AuthSessionService;
import com.transportplatform.tms.features.auth.domain.AppUser;
import com.transportplatform.tms.features.auth.domain.AppUserRepository;
import com.transportplatform.tms.features.auth.domain.RoleName;
import com.transportplatform.tms.features.auth.domain.UserStatus;
import com.transportplatform.tms.features.role.api.request.CreateStaffRoleRequest;
import com.transportplatform.tms.features.role.api.request.BulkRoleAssignmentRequest;
import com.transportplatform.tms.features.role.api.request.RoleAssignmentCancellationRequest;
import com.transportplatform.tms.features.role.api.request.RoleAssignmentChangeRequest;
import com.transportplatform.tms.features.role.api.request.RoleAssignmentDecisionRequest;
import com.transportplatform.tms.features.role.api.request.StaffRoleActiveRequest;
import com.transportplatform.tms.features.role.api.request.UpdateStaffRoleRequest;
import com.transportplatform.tms.features.role.api.response.EffectiveUserPermissionsResponse;
import com.transportplatform.tms.features.role.api.response.PermissionCatalogItemResponse;
import com.transportplatform.tms.features.role.api.response.RoleAssignmentRequestResponse;
import com.transportplatform.tms.features.role.api.response.RoleAssignmentAuditResponse;
import com.transportplatform.tms.features.role.api.response.RoleAssignmentResultResponse;
import com.transportplatform.tms.features.role.api.response.StaffRoleAssignmentUserResponse;
import com.transportplatform.tms.features.role.api.response.StaffRoleResponse;
import com.transportplatform.tms.features.role.domain.PermissionRecord;
import com.transportplatform.tms.features.role.domain.PermissionRecordRepository;
import com.transportplatform.tms.features.role.domain.RoleAssignmentAction;
import com.transportplatform.tms.features.role.domain.RoleAssignmentAuditEvent;
import com.transportplatform.tms.features.role.domain.RoleAssignmentAuditHistory;
import com.transportplatform.tms.features.role.domain.RoleAssignmentAuditHistoryRepository;
import com.transportplatform.tms.features.role.domain.RoleAssignmentReason;
import com.transportplatform.tms.features.role.domain.RoleAssignmentRequest;
import com.transportplatform.tms.features.role.domain.RoleAssignmentRequestRepository;
import com.transportplatform.tms.features.role.domain.RoleAssignmentRequestStatus;
import com.transportplatform.tms.features.role.domain.RoleAssignmentStatus;
import com.transportplatform.tms.features.role.domain.RoleScopeType;
import com.transportplatform.tms.features.role.domain.PermissionSensitivity;
import com.transportplatform.tms.features.role.domain.StaffRole;
import com.transportplatform.tms.features.role.domain.StaffRoleRepository;
import com.transportplatform.tms.features.role.domain.UserRoleAssignment;
import com.transportplatform.tms.features.role.domain.UserRoleAssignmentRepository;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import java.time.Clock;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class StaffRbacService {

    private static final Set<String> NON_STAFF_DOMAINS = Set.of(
            "PLATFORM_ADMINISTRATION",
            "COMPANY_APPLICATIONS",
            "SUBSCRIPTION_MANAGEMENT",
            "FEATURE_FLAGS",
            "DRIVER_PORTAL",
            "RIDER_GUARDIAN_PORTAL",
            "ORGANIZATION_PORTAL");
    private static final Set<RoleName> PORTAL_IDENTITY_ROLES = Set.of(
            RoleName.ROLE_DRIVER,
            RoleName.ROLE_RIDER,
            RoleName.ROLE_GUARDIAN,
            RoleName.ROLE_ORGANIZATION_USER,
            RoleName.ROLE_VIEWER);

    private final StaffRoleRepository roleRepository;
    private final PermissionRecordRepository permissionRepository;
    private final UserRoleAssignmentRepository assignmentRepository;
    private final RoleAssignmentRequestRepository requestRepository;
    private final RoleAssignmentAuditHistoryRepository auditRepository;
    private final AppUserRepository appUserRepository;
    private final CurrentAuthenticatedUserService currentUserService;
    private final TransactionalStaffAuthorizationService transactionalAuthorizationService;
    private final RbacCatalogBootstrapService catalogBootstrapService;
    private final AuthSessionService authSessionService;
    private final Clock clock;

    public StaffRbacService(StaffRoleRepository roleRepository,
            PermissionRecordRepository permissionRepository,
            UserRoleAssignmentRepository assignmentRepository,
            RoleAssignmentRequestRepository requestRepository,
            RoleAssignmentAuditHistoryRepository auditRepository,
            AppUserRepository appUserRepository,
            CurrentAuthenticatedUserService currentUserService,
            TransactionalStaffAuthorizationService transactionalAuthorizationService,
            RbacCatalogBootstrapService catalogBootstrapService,
            AuthSessionService authSessionService,
            Clock clock) {
        this.roleRepository = roleRepository;
        this.permissionRepository = permissionRepository;
        this.assignmentRepository = assignmentRepository;
        this.requestRepository = requestRepository;
        this.auditRepository = auditRepository;
        this.appUserRepository = appUserRepository;
        this.currentUserService = currentUserService;
        this.transactionalAuthorizationService = transactionalAuthorizationService;
        this.catalogBootstrapService = catalogBootstrapService;
        this.authSessionService = authSessionService;
        this.clock = clock;
    }

    @Transactional
    public List<StaffRoleResponse> listTenantRoles() {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.ROLE_VIEW);
        return roleRepository.findByScopeTypeAndTenantIdOrderByDisplayNameAsc(RoleScopeType.TENANT, actor.tenantId())
                .stream().filter(role -> role.getTemplateKey() == null
                        || !PORTAL_IDENTITY_ROLES.stream().anyMatch(name -> name.name().equals(role.getTemplateKey())))
                .map(this::toResponse).toList();
    }

    @Transactional
    public List<StaffRoleResponse> listPlatformRoles() {
        requirePlatformPermission(TransportPermission.ROLE_VIEW);
        return roleRepository.findByScopeTypeAndTenantIdIsNullOrderByDisplayNameAsc(RoleScopeType.PLATFORM)
                .stream().map(this::toResponse).toList();
    }

    @Transactional
    public List<PermissionCatalogItemResponse> listTenantPermissions() {
        requireTenantPermission(TransportPermission.ROLE_VIEW);
        return permissionRepository.findByActiveTrueOrderByDomainKeyAscPermissionKeyAsc().stream()
                .filter(this::isTenantAssignablePermission)
                .map(this::toPermissionCatalogItem)
                .toList();
    }

    @Transactional
    public List<PermissionCatalogItemResponse> listPlatformPermissions() {
        requirePlatformPermission(TransportPermission.ROLE_VIEW);
        return permissionCatalog();
    }

    @Transactional
    public StaffRoleResponse getTenantRole(Long roleId) {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.ROLE_VIEW);
        return toResponse(findScopedRole(roleId, RoleScopeType.TENANT, actor.tenantId(), false));
    }

    @Transactional
    public StaffRoleResponse getPlatformRole(Long roleId) {
        requirePlatformPermission(TransportPermission.ROLE_VIEW);
        return toResponse(findScopedRole(roleId, RoleScopeType.PLATFORM, null, false));
    }

    @Transactional
    public StaffRoleResponse createTenantRole(CreateStaffRoleRequest request) {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.ROLE_CREATE);
        String name = request.name().trim();
        String description = request.description().trim();
        if (roleRepository.existsByTenantIdAndDisplayNameIgnoreCase(actor.tenantId(), name)) {
            throw conflict("A role with this name already exists in the tenant.");
        }
        Set<String> requestedKeys = Set.copyOf(request.permissionKeys());
        List<PermissionRecord> permissions = resolveTenantPermissions(requestedKeys);
        transactionalAuthorizationService.requirePermissionKeys(requestedKeys);
        InstantNow now = new InstantNow(clock.instant());
        StaffRole role = new StaffRole(
                "tenant:" + actor.tenantId() + ":custom:" + UUID.randomUUID(),
                null,
                actor.tenantId(),
                RoleScopeType.TENANT,
                name,
                description,
                false,
                true,
                true,
                actorId(actor),
                now.value());
        role.replacePermissions(Set.copyOf(permissions), actorId(actor), now.value());
        try {
            role = roleRepository.saveAndFlush(role);
        } catch (DataIntegrityViolationException exception) {
            throw conflict("A role with this name already exists in the tenant.");
        }
        audit(role, null, actor.id(), null, RoleAssignmentAuditEvent.ROLE_CREATED, null, null,
                RoleAssignmentReason.RESPONSIBILITY_CHANGE, "Created a tenant-defined staff role.",
                roleDefinitionSummary(role.getDisplayName(), role.getDescription(),
                        role.getPermissions().stream().map(PermissionRecord::getPermissionKey).collect(Collectors.toSet())));
        return toResponse(role);
    }

    @Transactional
    public StaffRoleResponse updateTenantRole(Long roleId, UpdateStaffRoleRequest request) {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.ROLE_UPDATE);
        String name = request.name().trim();
        String description = request.description().trim();
        StaffRole role = findScopedRole(roleId, RoleScopeType.TENANT, actor.tenantId(), true);
        if (role.isSystemRole()) {
            throw denied("Tenant system role templates cannot be modified.");
        }
        if (role.getVersion() != request.expectedVersion()) {
            throw conflict("The role was modified by another request. Reload it and retry.");
        }
        if (roleRepository.existsByTenantIdAndDisplayNameIgnoreCaseAndIdNot(actor.tenantId(), name, roleId)) {
            throw conflict("A role with this name already exists in the tenant.");
        }
        String previousName = role.getDisplayName();
        String previousDescription = role.getDescription();
        Set<String> previousPermissionKeys = role.getPermissions().stream()
                .map(PermissionRecord::getPermissionKey)
                .collect(Collectors.toSet());
        Set<String> requestedKeys = Set.copyOf(request.permissionKeys());
        List<PermissionRecord> permissions = resolveTenantPermissions(requestedKeys);
        transactionalAuthorizationService.requirePermissionKeys(requestedKeys);
        Set<String> currentKeys = role.getPermissions().stream()
                .map(PermissionRecord::getPermissionKey)
                .collect(Collectors.toSet());
        boolean addsSensitivePermission = permissions.stream()
                .anyMatch(permission -> !permission.getSensitivityCodes().equals("STANDARD")
                        && !currentKeys.contains(permission.getPermissionKey()));
        if (addsSensitivePermission
                && assignmentRepository.countByRole_IdAndStatus(roleId, RoleAssignmentStatus.ACTIVE) > 0) {
            throw conflict("Sensitive permissions cannot be added to a role with active assignments. "
                    + "Create a replacement role and submit assignments for independent approval.");
        }
        role.updateDefinition(name, description, Set.copyOf(permissions), actorId(actor), clock.instant());
        try {
            roleRepository.saveAndFlush(role);
        } catch (DataIntegrityViolationException exception) {
            throw conflict("A role with this name already exists in the tenant.");
        }
        audit(role, null, actor.id(), null, RoleAssignmentAuditEvent.ROLE_UPDATED, null, null,
                RoleAssignmentReason.RESPONSIBILITY_CHANGE, "Updated a tenant-defined staff role.",
                "before=" + roleDefinitionSummary(previousName, previousDescription, previousPermissionKeys)
                        + "\nafter=" + roleDefinitionSummary(
                                role.getDisplayName(), role.getDescription(), requestedKeys));
        invalidateAssignedUserSessions(role);
        return toResponse(role);
    }

    @Transactional
    public StaffRoleResponse setTenantRoleActive(Long roleId, StaffRoleActiveRequest request) {
        AuthenticatedUser actor = requireTenantPermission(request.active()
                ? TransportPermission.ROLE_UPDATE
                : TransportPermission.ROLE_DEACTIVATE);
        validateReason(request.reason(), request.reasonText());
        StaffRole role = findScopedRole(roleId, RoleScopeType.TENANT, actor.tenantId(), true);
        if (role.isSystemRole()) {
            throw denied("Tenant system role templates cannot be deactivated or modified.");
        }
        if (role.isActive() != request.active()) {
            role.setActive(request.active(), actorId(actor), clock.instant());
            roleRepository.saveAndFlush(role);
            audit(role, null, actor.id(), null,
                    request.active() ? RoleAssignmentAuditEvent.ROLE_ACTIVATED
                            : RoleAssignmentAuditEvent.ROLE_DEACTIVATED,
                    null, null, request.reason(), normalizeReasonText(request.reasonText()),
                    "active=" + !request.active() + "->" + request.active());
            invalidateAssignedUserSessions(role);
        }
        return toResponse(role);
    }

    @Transactional
    public RoleAssignmentResultResponse assignTenantRole(Long roleId, Long targetUserId,
            RoleAssignmentChangeRequest request) {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.ROLE_ASSIGN);
        return changeAssignment(RoleScopeType.TENANT, actor.tenantId(), roleId, targetUserId,
                RoleAssignmentAction.ASSIGN, request, actor);
    }

    @Transactional
    public RoleAssignmentResultResponse revokeTenantRole(Long roleId, Long targetUserId,
            RoleAssignmentChangeRequest request) {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.ROLE_REVOKE);
        return changeAssignment(RoleScopeType.TENANT, actor.tenantId(), roleId, targetUserId,
                RoleAssignmentAction.REVOKE, request, actor);
    }

    @Transactional
    public RoleAssignmentResultResponse assignPlatformRole(Long roleId, Long targetUserId,
            RoleAssignmentChangeRequest request) {
        AuthenticatedUser actor = requirePlatformPermission(TransportPermission.ROLE_ASSIGN);
        return changeAssignment(RoleScopeType.PLATFORM, null, roleId, targetUserId,
                RoleAssignmentAction.ASSIGN, request, actor);
    }

    @Transactional
    public RoleAssignmentResultResponse revokePlatformRole(Long roleId, Long targetUserId,
            RoleAssignmentChangeRequest request) {
        AuthenticatedUser actor = requirePlatformPermission(TransportPermission.ROLE_REVOKE);
        return changeAssignment(RoleScopeType.PLATFORM, null, roleId, targetUserId,
                RoleAssignmentAction.REVOKE, request, actor);
    }

    @Transactional
    public List<RoleAssignmentResultResponse> assignTenantRoles(Long targetUserId,
            BulkRoleAssignmentRequest request) {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.ROLE_ASSIGN);
        return assignRoles(RoleScopeType.TENANT, actor.tenantId(), targetUserId, request, actor);
    }

    @Transactional
    public List<RoleAssignmentResultResponse> assignPlatformRoles(Long targetUserId,
            BulkRoleAssignmentRequest request) {
        AuthenticatedUser actor = requirePlatformPermission(TransportPermission.ROLE_ASSIGN);
        return assignRoles(RoleScopeType.PLATFORM, null, targetUserId, request, actor);
    }

    private List<RoleAssignmentResultResponse> assignRoles(RoleScopeType scopeType, String tenantId,
            Long targetUserId, BulkRoleAssignmentRequest request, AuthenticatedUser actor) {
        validateReason(request.reason(), request.reasonText());
        if (request.roleIds().stream().distinct().count() != request.roleIds().size()) {
            throw validation("The role list must not contain duplicates.");
        }
        RoleAssignmentChangeRequest change = new RoleAssignmentChangeRequest(request.reason(), request.reasonText());
        return request.roleIds().stream()
                .map(roleId -> changeAssignment(scopeType, tenantId, roleId,
                        targetUserId, RoleAssignmentAction.ASSIGN, change, actor))
                .toList();
    }

    @Transactional
    public RoleAssignmentRequestResponse approveRequest(String requestKey, RoleAssignmentDecisionRequest decision) {
        return reviewRequest(requestKey, decision, true);
    }

    @Transactional
    public RoleAssignmentRequestResponse rejectRequest(String requestKey, RoleAssignmentDecisionRequest decision) {
        return reviewRequest(requestKey, decision, false);
    }

    @Transactional
    public RoleAssignmentRequestResponse cancelRequest(
            String requestKey, RoleAssignmentCancellationRequest cancellation) {
        AuthenticatedUser actor = currentUserService.requireCurrentUser();
        RoleAssignmentRequest request = requestRepository.lockByRequestKey(requestKey)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Role assignment request was not found."));
        TransportPermission permission = request.getAction() == RoleAssignmentAction.ASSIGN
                ? TransportPermission.ROLE_ASSIGN
                : TransportPermission.ROLE_REVOKE;
        requireManagerScope(actor, request.getScopeType(), request.getTenantId(), permission);
        if (!request.isPending()) {
            throw conflict("The role assignment request is no longer pending.");
        }
        if (!actor.id().equals(request.getRequesterUserId())) {
            throw denied("Only the request creator can cancel a pending role assignment request.");
        }
        String reason = cancellation.reason().trim();
        request.cancel(reason, clock.instant());
        requestRepository.save(request);
        audit(request.getRole(), request.getTargetUserId(), actor.id(), request,
                RoleAssignmentAuditEvent.CANCELLED, null, null, request.getReason(), reason);
        return toResponse(request);
    }

    @Transactional
    public List<RoleAssignmentRequestResponse> listTenantPendingRequests() {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.ROLE_APPROVE_ASSIGNMENT);
        return requestRepository.findByScopeTypeAndTenantIdAndStatusOrderByRequestedAtAsc(
                        RoleScopeType.TENANT, actor.tenantId(), RoleAssignmentRequestStatus.PENDING)
                .stream().map(this::toResponse).toList();
    }

    @Transactional
    public List<RoleAssignmentRequestResponse> listPlatformPendingRequests() {
        requirePlatformPermission(TransportPermission.ROLE_APPROVE_ASSIGNMENT);
        return requestRepository.findByScopeTypeAndTenantIdAndStatusOrderByRequestedAtAsc(
                        RoleScopeType.PLATFORM, null, RoleAssignmentRequestStatus.PENDING)
                .stream().map(this::toResponse).toList();
    }

    @Transactional
    public List<RoleAssignmentAuditResponse> tenantAssignmentHistory(Long targetUserId) {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.AUDIT_LOG_VIEW);
        AppUser target = appUserRepository.findByIdAndTenantId(targetUserId, actor.tenantId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "User was not found in the current tenant."));
        return auditRepository.findByTargetUserIdOrderByCreatedAtDesc(target.getId()).stream()
                .filter(event -> java.util.Objects.equals(event.getTenantId(), actor.tenantId()))
                .map(this::toAuditResponse)
                .toList();
    }

    @Transactional
    public List<RoleAssignmentAuditResponse> platformAssignmentHistory(Long targetUserId) {
        AuthenticatedUser actor = requirePlatformPermission(TransportPermission.AUDIT_LOG_VIEW);
        AppUser target = appUserRepository.findById(targetUserId)
                .filter(user -> user.getTenantId() == null)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Platform user was not found."));
        return auditRepository.findByTargetUserIdOrderByCreatedAtDesc(target.getId()).stream()
                .filter(event -> event.getScopeType() == RoleScopeType.PLATFORM)
                .map(this::toAuditResponse)
                .toList();
    }

    @Transactional
    public List<StaffRoleAssignmentUserResponse> tenantRoleUsers(Long roleId) {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.ROLE_VIEW);
        StaffRole role = findScopedRole(roleId, RoleScopeType.TENANT, actor.tenantId(), false);
        return roleUsers(role);
    }

    @Transactional
    public List<StaffRoleAssignmentUserResponse> platformRoleUsers(Long roleId) {
        requirePlatformPermission(TransportPermission.ROLE_VIEW);
        StaffRole role = findScopedRole(roleId, RoleScopeType.PLATFORM, null, false);
        return roleUsers(role);
    }

    @Transactional
    public List<RoleAssignmentAuditResponse> tenantRoleHistory(Long roleId) {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.AUDIT_LOG_VIEW);
        StaffRole role = findScopedRole(roleId, RoleScopeType.TENANT, actor.tenantId(), false);
        return auditRepository.findByRole_IdOrderByCreatedAtDesc(role.getId()).stream()
                .map(this::toAuditResponse)
                .toList();
    }

    @Transactional
    public List<RoleAssignmentAuditResponse> platformRoleHistory(Long roleId) {
        requirePlatformPermission(TransportPermission.AUDIT_LOG_VIEW);
        StaffRole role = findScopedRole(roleId, RoleScopeType.PLATFORM, null, false);
        return auditRepository.findByRole_IdOrderByCreatedAtDesc(role.getId()).stream()
                .map(this::toAuditResponse)
                .toList();
    }

    @Transactional
    public EffectiveUserPermissionsResponse tenantEffectivePermissions(Long userId) {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.ROLE_VIEW);
        AppUser target = appUserRepository.findByIdAndTenantId(userId, actor.tenantId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "User was not found in the current tenant."));
        return new EffectiveUserPermissionsResponse(target.getId(), actor.tenantId(),
                effectivePermissionKeys(target.getId(), actor.tenantId()).stream().sorted().toList());
    }

    @Transactional
    public EffectiveUserPermissionsResponse platformEffectivePermissions(Long userId) {
        AuthenticatedUser actor = requirePlatformPermission(TransportPermission.ROLE_VIEW);
        AppUser target = appUserRepository.findById(userId)
                .filter(user -> user.getTenantId() == null)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Platform user was not found."));
        return new EffectiveUserPermissionsResponse(target.getId(), actor.tenantId(),
                effectivePermissionKeys(target.getId(), null).stream().sorted().toList());
    }

    @Transactional
    public List<StaffRoleResponse> tenantUserRoles(Long userId) {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.ROLE_VIEW);
        AppUser target = appUserRepository.findByIdAndTenantId(userId, actor.tenantId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "User was not found in the current tenant."));
        return assignmentRepository.findByUserId(target.getId()).stream()
                .filter(assignment -> assignment.getStatus() == RoleAssignmentStatus.ACTIVE)
                .map(UserRoleAssignment::getRole)
                .filter(role -> role.getScopeType() == RoleScopeType.TENANT
                        && java.util.Objects.equals(role.getTenantId(), actor.tenantId()))
                .sorted(java.util.Comparator.comparing(StaffRole::getDisplayName))
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public List<StaffRoleResponse> platformUserRoles(Long userId) {
        requirePlatformPermission(TransportPermission.ROLE_VIEW);
        AppUser target = appUserRepository.findById(userId)
                .filter(user -> user.getTenantId() == null)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Platform user was not found."));
        return assignmentRepository.findByUserId(target.getId()).stream()
                .filter(assignment -> assignment.getStatus() == RoleAssignmentStatus.ACTIVE)
                .map(UserRoleAssignment::getRole)
                .filter(role -> role.getScopeType() == RoleScopeType.PLATFORM && role.getTenantId() == null)
                .sorted(java.util.Comparator.comparing(StaffRole::getDisplayName))
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public List<RoleAssignmentRequestResponse> tenantUserPendingRequests(Long userId) {
        AuthenticatedUser actor = requireTenantPermission(TransportPermission.ROLE_VIEW);
        AppUser target = appUserRepository.findByIdAndTenantId(userId, actor.tenantId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "User was not found in the current tenant."));
        return requestRepository
                .findByScopeTypeAndTenantIdAndStatusAndTargetUserIdOrderByRequestedAtAsc(
                        RoleScopeType.TENANT, actor.tenantId(), RoleAssignmentRequestStatus.PENDING, target.getId())
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public List<RoleAssignmentRequestResponse> platformUserPendingRequests(Long userId) {
        requirePlatformPermission(TransportPermission.ROLE_VIEW);
        AppUser target = appUserRepository.findById(userId)
                .filter(user -> user.getTenantId() == null)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Platform user was not found."));
        return requestRepository
                .findByScopeTypeAndTenantIdAndStatusAndTargetUserIdOrderByRequestedAtAsc(
                        RoleScopeType.PLATFORM, null, RoleAssignmentRequestStatus.PENDING, target.getId())
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public Set<String> effectivePermissionKeys(Long userId, String tenantId) {
        return Set.copyOf(assignmentRepository.findEffectivePermissionKeys(userId, tenantId));
    }

    @Transactional
    public void synchronizeLegacyRoles(AppUser user, Long actorId, RoleAssignmentReason reason) {
        if (actorId != null) {
            enforceLegacyAssignmentPermissions(user, actorId);
        }
        catalogBootstrapService.synchronizeLegacyAssignments(user, actorId, reason);
    }

    private void enforceLegacyAssignmentPermissions(AppUser user, Long actorId) {
        AuthenticatedUser actor = currentUserService.requireCurrentUser();
        if (!java.util.Objects.equals(actor.id(), actorId)
                || !java.util.Objects.equals(actor.tenantId(), user.getTenantId())) {
            throw denied("User role changes must be performed by an authorized administrator in the same scope.");
        }
        Map<RoleName, StaffRole> systemRoles = catalogBootstrapService.systemRolesFor(user.getTenantId());
        Map<Long, UserRoleAssignment> existingByRole = assignmentRepository.findByUserId(user.getId()).stream()
                .collect(Collectors.toMap(assignment -> assignment.getRole().getId(), assignment -> assignment));
        Set<StaffRole> addedRoles = user.getRoles().stream()
                .filter(roleName -> !PORTAL_IDENTITY_ROLES.contains(roleName))
                .map(systemRoles::get)
                .filter(java.util.Objects::nonNull)
                .filter(role -> {
                    UserRoleAssignment assignment = existingByRole.get(role.getId());
                    return assignment == null || assignment.getStatus() != RoleAssignmentStatus.ACTIVE;
                })
                .collect(Collectors.toSet());
        Set<StaffRole> removedRoles = existingByRole.values().stream()
                .filter(assignment -> assignment.getStatus() == RoleAssignmentStatus.ACTIVE)
                .filter(assignment -> {
                    String templateKey = assignment.getRole().getTemplateKey();
                    if (templateKey == null) return false;
                    try {
                        return !user.getRoles().contains(RoleName.valueOf(templateKey));
                    } catch (IllegalArgumentException ex) {
                        return false;
                    }
                })
                .map(UserRoleAssignment::getRole)
                .collect(Collectors.toSet());
        if (!addedRoles.isEmpty()) {
            if (actor.id().equals(user.getId())) {
                throw denied("Users cannot assign a role to themselves.");
            }
            transactionalAuthorizationService.requirePermission(TransportPermission.ROLE_ASSIGN);
            if (addedRoles.stream().anyMatch(this::requiresIndependentApproval)) {
                throw conflict("Sensitive role changes must be submitted through the role-assignment request workflow.");
            }
            Set<String> delegatedPermissions = addedRoles.stream()
                    .flatMap(role -> role.getPermissions().stream())
                    .map(PermissionRecord::getPermissionKey)
                    .collect(Collectors.toSet());
            transactionalAuthorizationService.requirePermissionKeys(delegatedPermissions);
        }
        if (!removedRoles.isEmpty()) {
            transactionalAuthorizationService.requirePermission(TransportPermission.ROLE_REVOKE);
        }
    }

    private RoleAssignmentResultResponse changeAssignment(RoleScopeType scopeType, String tenantId,
            Long roleId, Long targetUserId, RoleAssignmentAction action, RoleAssignmentChangeRequest request,
            AuthenticatedUser actor) {
        validateReason(request.reason(), request.reasonText());
        StaffRole role = findScopedRole(roleId, scopeType, tenantId, true);
        if (action == RoleAssignmentAction.ASSIGN && (!role.isActive() || !role.isAssignable())) {
            throw conflict("The requested role is inactive or cannot be assigned.");
        }
        if (action == RoleAssignmentAction.ASSIGN) {
            if (actor.id().equals(targetUserId)) {
                throw denied("Users cannot assign a role to themselves.");
            }
            ensureCanDelegate(role);
        }
        AppUser target = lockTarget(targetUserId);
        validateTargetScope(target, scopeType, tenantId, role);
        UserRoleAssignment existing = assignmentRepository
                .lockByUserIdAndRoleId(target.getId(), role.getId()).orElse(null);
        if (action == RoleAssignmentAction.ASSIGN && existing != null
                && existing.getStatus() == RoleAssignmentStatus.ACTIVE) {
            throw conflict("The user already has this active role.");
        }
        if (action == RoleAssignmentAction.REVOKE && (existing == null
                || existing.getStatus() != RoleAssignmentStatus.ACTIVE)) {
            throw conflict("The user does not have this active role.");
        }
        if (action == RoleAssignmentAction.ASSIGN && requiresIndependentApproval(role)) {
            RoleAssignmentRequest pending = createRequest(role, target, action, request, actor);
            return new RoleAssignmentResultResponse(target.getId(), role.getId(),
                    existing == null ? null : existing.getStatus(), pending.getRequestKey(), true);
        }
        applyAssignment(role, target, existing, action, request.reason(), request.reasonText(), actor.id());
        return new RoleAssignmentResultResponse(target.getId(), role.getId(),
                action == RoleAssignmentAction.ASSIGN ? RoleAssignmentStatus.ACTIVE : RoleAssignmentStatus.INACTIVE,
                null, false);
    }

    private RoleAssignmentRequest createRequest(StaffRole role, AppUser target, RoleAssignmentAction action,
            RoleAssignmentChangeRequest request, AuthenticatedUser actor) {
        String requestKey = UUID.randomUUID().toString();
        String pendingKey = role.getScopeType() + ":" + String.valueOf(role.getTenantId()) + ":"
                + role.getId() + ":" + target.getId() + ":" + action;
        RoleAssignmentRequest pending = new RoleAssignmentRequest(
                requestKey,
                role.getTenantId(),
                role.getScopeType(),
                role,
                target.getId(),
                actor.id(),
                action,
                request.reason(),
                normalizeReasonText(request.reasonText()),
                target.getSecurityVersion(),
                pendingKey,
                clock.instant());
        try {
            pending = requestRepository.saveAndFlush(pending);
        } catch (DataIntegrityViolationException exception) {
            throw conflict("A pending request already exists for this role assignment.");
        }
        audit(role, target.getId(), actor.id(), pending, RoleAssignmentAuditEvent.REQUESTED,
                null, null, request.reason(), normalizeReasonText(request.reasonText()));
        return pending;
    }

    private RoleAssignmentRequestResponse reviewRequest(String requestKey,
            RoleAssignmentDecisionRequest decision, boolean approved) {
        AuthenticatedUser reviewer = currentUserService.requireCurrentUser();
        RoleAssignmentRequest request = requestRepository.lockByRequestKey(requestKey)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Role assignment request was not found."));
        requireManagerScope(reviewer, request.getScopeType(), request.getTenantId());
        if (!request.isPending()) {
            throw conflict("The role assignment request is no longer pending.");
        }
        if (reviewer.id().equals(request.getRequesterUserId()) || reviewer.id().equals(request.getTargetUserId())) {
            throw denied("The requester and target cannot approve or reject this request.");
        }
        if (approved) {
            StaffRole role = findScopedRole(request.getRole().getId(), request.getScopeType(),
                    request.getTenantId(), true);
            if (!role.isActive() || !role.isAssignable() || role.getVersion() != request.getExpectedRoleVersion()) {
                throw conflict("The role changed or became unavailable after the request was submitted.");
            }
            AppUser target = lockTarget(request.getTargetUserId());
            if (target.getSecurityVersion() != request.getExpectedTargetSecurityVersion()) {
                throw conflict("The target account changed after the request was submitted.");
            }
            validateTargetScope(target, request.getScopeType(), request.getTenantId(), role);
            UserRoleAssignment existing = assignmentRepository.lockByUserIdAndRoleId(target.getId(), role.getId())
                    .orElse(null);
            if (request.getAction() == RoleAssignmentAction.ASSIGN && existing != null
                    && existing.getStatus() == RoleAssignmentStatus.ACTIVE) {
                throw conflict("The user already has this active role.");
            }
            if (request.getAction() == RoleAssignmentAction.REVOKE && (existing == null
                    || existing.getStatus() != RoleAssignmentStatus.ACTIVE)) {
                throw conflict("The user no longer has this active role.");
            }
            applyAssignment(role, target, existing, request.getAction(), request.getReason(),
                    request.getReasonText(), reviewer.id());
        }
        request.decide(reviewer.id(), approved, decision.reason().trim(), clock.instant());
        requestRepository.save(request);
        audit(request.getRole(), request.getTargetUserId(), reviewer.id(), request,
                approved ? RoleAssignmentAuditEvent.APPROVED : RoleAssignmentAuditEvent.REJECTED,
                null, null, request.getReason(), decision.reason().trim());
        return toResponse(request);
    }

    private void applyAssignment(StaffRole role, AppUser target, UserRoleAssignment existing,
            RoleAssignmentAction action, RoleAssignmentReason reason, String reasonText, Long actorId) {
        InstantNow now = new InstantNow(clock.instant());
        if (action == RoleAssignmentAction.REVOKE) {
            ensureAdministratorContinuity(role, target, actorId);
        }
        RoleAssignmentStatus previous = existing == null ? null : existing.getStatus();
        if (action == RoleAssignmentAction.ASSIGN) {
            if (existing == null) {
                existing = new UserRoleAssignment(target.getId(), role, target.getTenantId(),
                        role.getScopeType(), reason, normalizeReasonText(reasonText), actorId, now.value());
            } else {
                existing.activate(reason, normalizeReasonText(reasonText), actorId, now.value());
            }
        } else {
            existing.deactivate(reason, normalizeReasonText(reasonText), actorId, now.value());
        }
        assignmentRepository.save(existing);
        applyLegacyRole(role, target, action);
        authSessionService.revokeAllForUser(target.getId());
        audit(role, target.getId(), actorId, null,
                action == RoleAssignmentAction.ASSIGN ? RoleAssignmentAuditEvent.ASSIGNED
                        : RoleAssignmentAuditEvent.REVOKED,
                previous,
                action == RoleAssignmentAction.ASSIGN ? RoleAssignmentStatus.ACTIVE : RoleAssignmentStatus.INACTIVE,
                reason, normalizeReasonText(reasonText));
    }

    private void applyLegacyRole(StaffRole role, AppUser target, RoleAssignmentAction action) {
        if (!role.isSystemRole() || role.getTemplateKey() == null) {
            return;
        }
        RoleName roleName;
        try {
            roleName = RoleName.valueOf(role.getTemplateKey());
        } catch (IllegalArgumentException ex) {
            throw new IllegalStateException("System role template does not map to a legacy role.", ex);
        }
        if (roleName == RoleName.ROLE_PLATFORM_ADMIN && target.getTenantId() != null) {
            throw denied("Platform roles cannot be assigned to tenant users.");
        }
        if (roleName != RoleName.ROLE_PLATFORM_ADMIN && target.getTenantId() == null) {
            throw denied("Tenant roles cannot be assigned to platform users.");
        }
        Set<RoleName> roles = target.getRoles().isEmpty()
                ? EnumSet.noneOf(RoleName.class)
                : EnumSet.copyOf(target.getRoles());
        if (action == RoleAssignmentAction.ASSIGN) {
            roles.add(roleName);
        } else {
            roles.remove(roleName);
        }
        target.setRoles(roles);
        appUserRepository.save(target);
    }

    private void ensureAdministratorContinuity(StaffRole role, AppUser target, Long actorId) {
        RoleName template = systemRoleName(role);
        if (template != RoleName.ROLE_PLATFORM_ADMIN && template != RoleName.ROLE_TENANT_ADMIN) {
            return;
        }
        if (target.getStatus() != UserStatus.ACTIVE || !target.getRoles().contains(template)) {
            return;
        }
        if (target.getId().equals(actorId)) {
            throw denied("You cannot remove your own administrative access.");
        }
        if (appUserRepository.lockActiveAdministrators(target.getTenantId(), template, UserStatus.ACTIVE).size() <= 1) {
            throw conflict("The last active administrator cannot be removed. Assign another administrator first.");
        }
    }

    private void validateTargetScope(AppUser target, RoleScopeType scopeType, String tenantId, StaffRole role) {
        if (!target.isActiveForLogin()) {
            throw conflict("Roles can only be assigned to active user accounts.");
        }
        if (scopeType == RoleScopeType.TENANT && !tenantId.equals(target.getTenantId())) {
            throw denied("A tenant administrator cannot assign roles outside the current tenant.");
        }
        if (scopeType == RoleScopeType.PLATFORM && target.getTenantId() != null) {
            throw denied("Platform roles cannot be assigned to tenant users.");
        }
        if (target.getRoles().stream().anyMatch(PORTAL_IDENTITY_ROLES::contains)) {
            throw denied("Portal identity accounts cannot receive configurable staff roles.");
        }
        if (role.getScopeType() != scopeType || !java.util.Objects.equals(role.getTenantId(), tenantId)) {
            throw denied("The role is outside the authorized tenant scope.");
        }
    }

    private AppUser lockTarget(Long userId) {
        return appUserRepository.lockByIdWithRoles(userId)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "User was not found."));
    }

    private StaffRole findScopedRole(Long roleId, RoleScopeType scopeType, String tenantId, boolean withPermissions) {
        return (withPermissions
                ? roleRepository.lockScopedRole(roleId, scopeType, tenantId)
                : roleRepository.findScopedWithPermissions(roleId, scopeType, tenantId))
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Role was not found in the authorized scope."));
    }

    private boolean requiresIndependentApproval(StaffRole role) {
        if (role.getScopeType() == RoleScopeType.PLATFORM) {
            return true;
        }
        return role.getPermissions().stream()
                .anyMatch(permission -> !permission.getSensitivityCodes().equals("STANDARD"));
    }

    private AuthenticatedUser requireTenantPermission(TransportPermission permission) {
        AuthenticatedUser actor = transactionalAuthorizationService.requirePermission(permission);
        if (actor.tenantId() == null || actor.tenantId().isBlank()) {
            throw denied("The required tenant role-management permission is missing.");
        }
        return actor;
    }

    private AuthenticatedUser requirePlatformPermission(TransportPermission permission) {
        AuthenticatedUser actor = transactionalAuthorizationService.requirePermission(permission);
        if (actor.tenantId() != null) {
            throw denied("The required platform role-management permission is missing.");
        }
        return actor;
    }

    private void requireManagerScope(AuthenticatedUser actor, RoleScopeType scopeType, String tenantId) {
        requireManagerScope(actor, scopeType, tenantId, TransportPermission.ROLE_APPROVE_ASSIGNMENT);
    }

    private void requireManagerScope(AuthenticatedUser actor, RoleScopeType scopeType, String tenantId,
            TransportPermission permission) {
        if (scopeType == RoleScopeType.PLATFORM) {
            if (actor.tenantId() != null) {
                throw denied("Platform role-assignment approval permission is required.");
            }
            transactionalAuthorizationService.requirePermission(permission);
            return;
        }
        transactionalAuthorizationService.requirePermission(permission);
        if (!java.util.Objects.equals(actor.tenantId(), tenantId)) {
            throw denied("The request is outside the current tenant scope.");
        }
    }

    private RoleName systemRoleName(StaffRole role) {
        if (!role.isSystemRole() || role.getTemplateKey() == null) {
            return null;
        }
        try {
            return RoleName.valueOf(role.getTemplateKey());
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private StaffRoleResponse toResponse(StaffRole role) {
        return new StaffRoleResponse(
                role.getId(),
                role.getRoleKey(),
                role.getTemplateKey(),
                role.getTenantId(),
                role.getScopeType(),
                role.getDisplayName(),
                role.getDescription(),
                role.isSystemRole(),
                role.isActive(),
                role.isAssignable(),
                role.getPermissions().stream()
                        .map(PermissionRecord::getPermissionKey)
                        .sorted()
                        .toList(),
                assignmentRepository.countByRole_IdAndStatus(role.getId(), RoleAssignmentStatus.ACTIVE),
                role.getVersion());
    }

    private List<StaffRoleAssignmentUserResponse> roleUsers(StaffRole role) {
        List<UserRoleAssignment> assignments = assignmentRepository.findByRole_IdAndStatusOrderByAssignedAtDesc(
                role.getId(), RoleAssignmentStatus.ACTIVE);
        Map<Long, AppUser> users = appUserRepository.findAllById(
                        assignments.stream().map(UserRoleAssignment::getUserId).collect(Collectors.toSet()))
                .stream()
                .filter(user -> java.util.Objects.equals(user.getTenantId(), role.getTenantId()))
                .collect(Collectors.toMap(AppUser::getId, user -> user));
        return assignments.stream()
                .filter(assignment -> users.containsKey(assignment.getUserId()))
                .map(assignment -> {
                    AppUser user = users.get(assignment.getUserId());
                    return new StaffRoleAssignmentUserResponse(
                            user.getId(),
                            user.getEmail(),
                            user.getFirstName(),
                            user.getLastName(),
                            assignment.getStatus(),
                            assignment.getReason(),
                            assignment.getReasonText(),
                            assignment.getAssignedAt(),
                            assignment.getAssignedByUserId());
                })
                .toList();
    }

    private List<PermissionCatalogItemResponse> permissionCatalog() {
        return permissionRepository.findByActiveTrueOrderByDomainKeyAscPermissionKeyAsc().stream()
                .map(this::toPermissionCatalogItem)
                .toList();
    }

    private PermissionCatalogItemResponse toPermissionCatalogItem(PermissionRecord permission) {
        return new PermissionCatalogItemResponse(
                permission.getPermissionKey(),
                permission.getDomainKey(),
                permission.getOperationKey(),
                permission.getDescription(),
                List.of(permission.getSensitivityCodes().split("\\|")));
    }

    private List<PermissionRecord> resolveTenantPermissions(Set<String> requestedKeys) {
        List<PermissionRecord> permissions = permissionRepository.findAllById(requestedKeys);
        if (permissions.size() != requestedKeys.size()
                || permissions.stream().anyMatch(permission -> !permission.isActive()
                        || !isTenantAssignablePermission(permission))) {
            throw validation("The role includes unknown, inactive, or non-staff permissions.");
        }
        return permissions;
    }

    private boolean isTenantAssignablePermission(PermissionRecord permission) {
        return !NON_STAFF_DOMAINS.contains(permission.getDomainKey())
                && !permission.getPermissionKey().startsWith("PLATFORM_")
                && !permission.getPermissionKey().equals("NOTIFICATION_DELIVERY_HEALTH_VIEW");
    }

    private void ensureCanDelegate(StaffRole role) {
        Set<String> permissionKeys = role.getPermissions().stream()
                .map(PermissionRecord::getPermissionKey)
                .collect(Collectors.toSet());
        transactionalAuthorizationService.requirePermissionKeys(permissionKeys);
    }

    private void invalidateAssignedUserSessions(StaffRole role) {
        assignmentRepository.findByRole_IdAndStatusOrderByAssignedAtDesc(
                        role.getId(), RoleAssignmentStatus.ACTIVE)
                .stream()
                .map(UserRoleAssignment::getUserId)
                .distinct()
                .forEach(authSessionService::revokeAllForUser);
    }

    private RoleAssignmentRequestResponse toResponse(RoleAssignmentRequest request) {
        return new RoleAssignmentRequestResponse(
                request.getId(),
                request.getRequestKey(),
                request.getTenantId(),
                request.getScopeType(),
                request.getRole().getId(),
                request.getTargetUserId(),
                request.getRequesterUserId(),
                request.getReviewerUserId(),
                request.getAction(),
                request.getStatus(),
                request.getReason(),
                request.getReasonText(),
                request.getRequestedAt(),
                request.getReviewedAt());
    }

    private RoleAssignmentAuditResponse toAuditResponse(com.transportplatform.tms.features.role.domain.RoleAssignmentAuditHistory event) {
        return new RoleAssignmentAuditResponse(
                event.getId(),
                event.getTenantId(),
                event.getRole().getId(),
                event.getRole().getDisplayName(),
                event.getTargetUserId(),
                event.getActorUserId(),
                event.getRequest() == null ? null : event.getRequest().getRequestKey(),
                event.getEventType(),
                event.getPreviousStatus(),
                event.getResultingStatus(),
                event.getReason(),
                event.getReasonText(),
                event.getChangeSummary(),
                event.getCreatedAt());
    }

    private void audit(StaffRole role, Long targetUserId, Long actorId, RoleAssignmentRequest request,
            RoleAssignmentAuditEvent event, RoleAssignmentStatus previous, RoleAssignmentStatus resulting,
            RoleAssignmentReason reason, String reasonText) {
        audit(role, targetUserId, actorId, request, event, previous, resulting, reason, reasonText, null);
    }

    private void audit(StaffRole role, Long targetUserId, Long actorId, RoleAssignmentRequest request,
            RoleAssignmentAuditEvent event, RoleAssignmentStatus previous, RoleAssignmentStatus resulting,
            RoleAssignmentReason reason, String reasonText, String changeSummary) {
        auditRepository.save(new RoleAssignmentAuditHistory(
                null,
                role.getTenantId(),
                role.getScopeType(),
                role,
                targetUserId,
                actorId,
                request,
                event,
                previous,
                resulting,
                reason,
                reasonText,
                changeSummary,
                clock.instant()));
    }

    private String roleDefinitionSummary(String name, String description, Set<String> permissionKeys) {
        return "name=" + name
                + "\ndescription=" + description
                + "\npermissionKeys=" + permissionKeys.stream().sorted().collect(Collectors.joining(","));
    }

    private void validateReason(RoleAssignmentReason reason, String reasonText) {
        if (reason == RoleAssignmentReason.OTHER && (reasonText == null || reasonText.isBlank())) {
            throw validation("A reason description is required when the reason code is OTHER.");
        }
    }

    private String normalizeReasonText(String reasonText) {
        return reasonText == null || reasonText.isBlank() ? null : reasonText.trim();
    }

    private String actorId(AuthenticatedUser actor) {
        return actor.id().toString();
    }

    private ApiException validation(String message) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, message);
    }

    private ApiException conflict(String message) {
        return new ApiException(ErrorCode.RESOURCE_CONFLICT, HttpStatus.CONFLICT, message);
    }

    private AccessDeniedException denied(String message) {
        return new AccessDeniedException(message);
    }

    private record InstantNow(java.time.Instant value) {
    }
}
