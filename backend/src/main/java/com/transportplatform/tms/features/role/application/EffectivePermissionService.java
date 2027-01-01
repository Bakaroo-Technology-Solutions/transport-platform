package com.transportplatform.tms.features.role.application;

import com.transportplatform.tms.features.role.domain.TransportPermission;
import com.transportplatform.tms.features.role.domain.UserRoleAssignmentRepository;
import java.util.Set;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EffectivePermissionService {

    private final UserRoleAssignmentRepository assignmentRepository;

    public EffectivePermissionService(UserRoleAssignmentRepository assignmentRepository) {
        this.assignmentRepository = assignmentRepository;
    }

    @Transactional(readOnly = true)
    public Set<String> resolvePermissionKeys(Long userId, String tenantId) {
        return Set.copyOf(assignmentRepository.findEffectivePermissionKeys(userId, tenantId));
    }

    @Transactional(readOnly = true)
    public boolean hasCurrentPermission(Long userId, String tenantId, TransportPermission permission) {
        return resolvePermissionKeys(userId, tenantId).contains(permission.name());
    }

    @Transactional
    public Set<String> lockCurrentPermissionKeys(Long userId, String tenantId) {
        return Set.copyOf(assignmentRepository.lockEffectivePermissionKeys(userId, tenantId));
    }

    public Set<SimpleGrantedAuthority> resolveAuthorities(Long userId, String tenantId) {
        return resolvePermissionKeys(userId, tenantId).stream()
                .map(permissionKey -> new SimpleGrantedAuthority("PERMISSION_" + permissionKey))
                .collect(java.util.stream.Collectors.toUnmodifiableSet());
    }

}
