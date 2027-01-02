package com.transportplatform.tms.features.role.application;

import com.transportplatform.tms.features.auth.domain.AppUser;
import com.transportplatform.tms.features.auth.domain.AppUserRepository;
import com.transportplatform.tms.features.auth.domain.RoleName;
import com.transportplatform.tms.features.role.domain.PermissionRecord;
import com.transportplatform.tms.features.role.domain.PermissionRecordRepository;
import com.transportplatform.tms.features.role.domain.RoleAssignmentAuditEvent;
import com.transportplatform.tms.features.role.domain.RoleAssignmentAuditHistory;
import com.transportplatform.tms.features.role.domain.RoleAssignmentAuditHistoryRepository;
import com.transportplatform.tms.features.role.domain.RoleAssignmentReason;
import com.transportplatform.tms.features.role.domain.RoleAssignmentStatus;
import com.transportplatform.tms.features.role.domain.RoleScopeType;
import com.transportplatform.tms.features.role.domain.StaffRole;
import com.transportplatform.tms.features.role.domain.StaffRoleRepository;
import com.transportplatform.tms.features.role.domain.SystemRoleTemplate;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import com.transportplatform.tms.features.role.domain.UserRoleAssignment;
import com.transportplatform.tms.features.role.domain.UserRoleAssignmentRepository;
import com.transportplatform.tms.features.tenant.domain.TenantRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.event.EventListener;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RbacCatalogBootstrapService {

    private static final Set<RoleName> STAFF_TEMPLATE_ROLES = Set.of(
            RoleName.ROLE_PLATFORM_ADMIN,
            RoleName.ROLE_TENANT_ADMIN,
            RoleName.ROLE_DISPATCHER,
            RoleName.ROLE_BILLING_ADMIN,
            RoleName.ROLE_COMPLIANCE_ADMIN);
    private static final Set<RoleName> PORTAL_TEMPLATE_ROLES = Set.of(
            RoleName.ROLE_DRIVER,
            RoleName.ROLE_RIDER,
            RoleName.ROLE_GUARDIAN,
            RoleName.ROLE_ORGANIZATION_USER,
            RoleName.ROLE_VIEWER);

    private final PermissionRecordRepository permissionRepository;
    private final StaffRoleRepository roleRepository;
    private final UserRoleAssignmentRepository assignmentRepository;
    private final RoleAssignmentAuditHistoryRepository auditRepository;
    private final AppUserRepository appUserRepository;
    private final TenantRepository tenantRepository;
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public RbacCatalogBootstrapService(PermissionRecordRepository permissionRepository,
            StaffRoleRepository roleRepository,
            UserRoleAssignmentRepository assignmentRepository,
            RoleAssignmentAuditHistoryRepository auditRepository,
            AppUserRepository appUserRepository,
            TenantRepository tenantRepository,
            JdbcTemplate jdbcTemplate,
            Clock clock) {
        this.permissionRepository = permissionRepository;
        this.roleRepository = roleRepository;
        this.assignmentRepository = assignmentRepository;
        this.auditRepository = auditRepository;
        this.appUserRepository = appUserRepository;
        this.tenantRepository = tenantRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void synchronizeAtStartup() {
        verifyMigrationPreflight();
        Map<String, PermissionRecord> permissions = synchronizeCatalog();
        ensureSystemRole(SystemRoleTemplate.PLATFORM_ADMIN, null, RoleScopeType.PLATFORM, permissions);
        tenantRepository.findAll().forEach(tenant -> ensureTenantRoleTemplates(tenant.getId()));
        synchronizeLegacyAssignments();
    }

    private void verifyMigrationPreflight() {
        List<String> failedChecks = jdbcTemplate.query(
                "select check_key from rbac_migration_preflight where check_status <> 'PASS' order by check_key",
                (resultSet, rowNumber) -> resultSet.getString("check_key"));
        if (!failedChecks.isEmpty()) {
            throw new IllegalStateException(
                    "Database RBAC migration preflight failed: " + String.join(", ", failedChecks)
                            + ". Legacy user_roles were retained; remediate the reported scope or assignment mismatch.");
        }
    }

    @Transactional
    public void ensureTenantRoleTemplates(String tenantId) {
        Map<String, PermissionRecord> permissions = synchronizeCatalog();
        for (SystemRoleTemplate template : tenantTemplates()) {
            if (template.role() == RoleName.ROLE_PLATFORM_ADMIN) {
                continue;
            }
            ensureSystemRole(template, tenantId, RoleScopeType.TENANT, permissions);
        }
    }

    @Transactional
    public void synchronizeLegacyAssignments(AppUser user, Long actorId, RoleAssignmentReason reason) {
        if (user.getId() == null) {
            throw new IllegalArgumentException("The user must be persisted before role assignments are synchronized.");
        }
        Map<RoleName, StaffRole> systemRoles = systemRolesFor(user.getTenantId());
        if (user.getTenantId() != null
                && systemRoles.size() < staffTemplates().size() - 1) {
            ensureTenantRoleTemplates(user.getTenantId());
            systemRoles = systemRolesFor(user.getTenantId());
        }
        Set<RoleName> desiredSystemRoles = user.getRoles().stream()
                .filter(role -> STAFF_TEMPLATE_ROLES.contains(role) || PORTAL_TEMPLATE_ROLES.contains(role))
                .filter(role -> role == RoleName.ROLE_PLATFORM_ADMIN
                        ? user.getTenantId() == null
                        : user.getTenantId() != null)
                .collect(Collectors.toCollection(() -> EnumSet.noneOf(RoleName.class)));

        for (UserRoleAssignment assignment : assignmentRepository.findByUserId(user.getId())) {
            StaffRole role = assignment.getRole();
            if (role.isSystemRole() && role.getTemplateKey() != null) {
                RoleName template = roleName(role.getTemplateKey());
                if (template != null && (STAFF_TEMPLATE_ROLES.contains(template)
                        || PORTAL_TEMPLATE_ROLES.contains(template)) && !desiredSystemRoles.contains(template)
                        && assignment.getStatus() == RoleAssignmentStatus.ACTIVE) {
                    assignment.deactivate(reason, "Synchronized from the legacy user role set.", actorId, clock.instant());
                    audit(assignment, actorId, RoleAssignmentAuditEvent.REVOKED,
                            RoleAssignmentStatus.ACTIVE, RoleAssignmentStatus.INACTIVE, reason,
                            "Synchronized from the legacy user role set.");
                }
            }
        }

        for (RoleName roleName : desiredSystemRoles) {
            StaffRole role = systemRoles.get(roleName);
            if (role == null) {
                throw new IllegalStateException("Missing database system role template for " + roleName);
            }
            UserRoleAssignment assignment = assignmentRepository.findByUserIdAndRole_Id(user.getId(), role.getId())
                    .orElse(null);
            if (assignment == null) {
                assignment = assignmentRepository.save(new UserRoleAssignment(user.getId(), role, user.getTenantId(),
                        role.getScopeType(), reason, "Synchronized from the legacy user role set.", actorId,
                        clock.instant()));
                audit(assignment, actorId, RoleAssignmentAuditEvent.ASSIGNED, null,
                        RoleAssignmentStatus.ACTIVE, reason, "Synchronized from the legacy user role set.");
            } else if (assignment.getStatus() != RoleAssignmentStatus.ACTIVE) {
                assignment.activate(reason, "Synchronized from the legacy user role set.", actorId, clock.instant());
                audit(assignment, actorId, RoleAssignmentAuditEvent.ASSIGNED, RoleAssignmentStatus.INACTIVE,
                        RoleAssignmentStatus.ACTIVE, reason, "Synchronized from the legacy user role set.");
            }
        }
    }

    @Transactional
    public Map<RoleName, StaffRole> systemRolesFor(String tenantId) {
        List<SystemRoleTemplate> templates = tenantId == null ? staffTemplates() : tenantTemplates();
        Map<RoleName, StaffRole> roles = templates.stream()
                .filter(template -> template.role() == RoleName.ROLE_PLATFORM_ADMIN
                        ? tenantId == null
                        : tenantId != null)
                .map(template -> roleRepository.findByTemplateKeyAndScopeTypeAndTenantId(
                                template.role().name(),
                                tenantId == null ? RoleScopeType.PLATFORM : RoleScopeType.TENANT,
                                tenantId)
                        .map(role -> Map.entry(template.role(), role)))
                .flatMap(java.util.Optional::stream)
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
        return roles;
    }

    private void synchronizeLegacyAssignments() {
        for (AppUser user : appUserRepository.findAll()) {
            synchronizeLegacyAssignments(user, null, RoleAssignmentReason.ACCESS_CORRECTION);
        }
    }

    private Map<String, PermissionRecord> synchronizeCatalog() {
        Instant now = clock.instant();
        Map<String, PermissionRecord> existing = permissionRepository.findAll().stream()
                .collect(Collectors.toMap(PermissionRecord::getPermissionKey, Function.identity()));
        for (TransportPermission permission : TransportPermission.values()) {
            String key = permission.name();
            String sensitivityCodes = permission.sensitivities().isEmpty()
                    ? "STANDARD"
                    : permission.sensitivities().stream().map(Enum::name).sorted().collect(Collectors.joining("|"));
            PermissionRecord record = existing.get(key);
            if (record == null) {
                record = new PermissionRecord(key, permission.domain().name(), permission.operation(),
                        permission.description(), sensitivityCodes, now);
                existing.put(key, record);
            } else {
                record.updateDefinition(permission.domain().name(), permission.operation(),
                        permission.description(), sensitivityCodes, now);
            }
        }
        permissionRepository.saveAll(existing.values());
        return permissionRepository.findAll().stream()
                .collect(Collectors.toUnmodifiableMap(PermissionRecord::getPermissionKey, Function.identity()));
    }

    private StaffRole ensureSystemRole(SystemRoleTemplate template, String tenantId, RoleScopeType scopeType,
            Map<String, PermissionRecord> permissionRecords) {
        String roleKey = scopeType == RoleScopeType.PLATFORM
                ? "platform:" + template.role().name()
                : "tenant:" + tenantId + ":" + template.role().name();
        StaffRole role = roleRepository.findByRoleKey(roleKey).orElseGet(() -> roleRepository.save(new StaffRole(
                roleKey, template.role().name(), tenantId, scopeType, template.displayName(), template.description(),
                true, true, template.assignable(), "RBAC_BOOTSTRAP", clock.instant())));
        Set<PermissionRecord> grants = template.permissions().stream()
                .map(TransportPermission::name)
                .map(permissionRecords::get)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Set<String> currentKeys = role.getPermissions().stream()
                .map(PermissionRecord::getPermissionKey)
                .collect(Collectors.toSet());
        Set<String> expectedKeys = grants.stream()
                .map(PermissionRecord::getPermissionKey)
                .collect(Collectors.toSet());
        if (!currentKeys.equals(expectedKeys)) {
            role.replacePermissions(grants, "RBAC_BOOTSTRAP", clock.instant());
            roleRepository.save(role);
        }
        return role;
    }

    private List<SystemRoleTemplate> staffTemplates() {
        return Arrays.stream(SystemRoleTemplate.values())
                .filter(template -> STAFF_TEMPLATE_ROLES.contains(template.role()))
                .toList();
    }

    private List<SystemRoleTemplate> tenantTemplates() {
        return Arrays.stream(SystemRoleTemplate.values())
                .filter(template -> STAFF_TEMPLATE_ROLES.contains(template.role())
                        || PORTAL_TEMPLATE_ROLES.contains(template.role()))
                .toList();
    }

    private RoleName roleName(String templateKey) {
        try {
            return RoleName.valueOf(templateKey);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private void audit(UserRoleAssignment assignment, Long actorId, RoleAssignmentAuditEvent event,
            RoleAssignmentStatus previous, RoleAssignmentStatus resulting, RoleAssignmentReason reason, String text) {
        StaffRole role = assignment.getRole();
        auditRepository.save(new RoleAssignmentAuditHistory(
                null,
                assignment.getTenantId(),
                assignment.getScopeType(),
                role,
                assignment.getUserId(),
                actorId,
                null,
                event,
                previous,
                resulting,
                reason,
                text,
                clock.instant()));
    }
}
