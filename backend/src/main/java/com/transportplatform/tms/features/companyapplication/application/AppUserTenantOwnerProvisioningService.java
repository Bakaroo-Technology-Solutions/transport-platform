package com.transportplatform.tms.features.companyapplication.application;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.features.auth.domain.AppUser;
import com.transportplatform.tms.features.auth.domain.AppUserRepository;
import com.transportplatform.tms.features.auth.domain.RoleName;
import com.transportplatform.tms.features.auth.domain.UserStatus;
import com.transportplatform.tms.features.role.application.StaffRbacService;
import com.transportplatform.tms.features.role.domain.RoleAssignmentReason;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AppUserTenantOwnerProvisioningService implements TenantOwnerProvisioningService {
    @org.springframework.beans.factory.annotation.Autowired private java.time.Clock temporaryPasswordClock;
    @org.springframework.beans.factory.annotation.Autowired
    private com.transportplatform.tms.features.saas.application.TenantEntitlementService entitlements;


    private final AppUserRepository appUserRepository;
    private final PasswordEncoder passwordEncoder;
    private final StaffRbacService staffRbacService;

    public AppUserTenantOwnerProvisioningService(AppUserRepository appUserRepository, PasswordEncoder passwordEncoder,
            StaffRbacService staffRbacService) {
        this.appUserRepository = appUserRepository;
        this.passwordEncoder = passwordEncoder;
        this.staffRbacService = staffRbacService;
    }

    @Override
    @Transactional
    public Long provisionOwner(String tenantId, String ownerEmail) {
        if (appUserRepository.existsByEmailIgnoreCase(ownerEmail)) {
            throw new ApiException(
                    ErrorCode.RESOURCE_CONFLICT,
                    HttpStatus.CONFLICT,
                    "An account already exists for the provided email.");
        }

        entitlements.requireOwnerCapacity(tenantId);
        AppUser user = new AppUser();
        user.setTenantId(tenantId);
        user.setEmail(ownerEmail.trim().toLowerCase());
        user.setFirstName("Company");
        user.setLastName("Administrator");
        byte[] bytes = new byte[32];
        new java.security.SecureRandom().nextBytes(bytes);
        String inaccessiblePassword = java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        user.setMustChangePassword(true);
        user.setPasswordHash(com.transportplatform.tms.common.security.PasswordEncoding.encode(passwordEncoder, inaccessiblePassword));
        user.setTemporaryPasswordExpiresAt(temporaryPasswordClock.instant().plusSeconds(86400));
        user.setStatus(UserStatus.ACTIVE);
        user.setRoles(Set.of(RoleName.ROLE_TENANT_ADMIN));
        AppUser saved = appUserRepository.save(user);
        staffRbacService.synchronizeLegacyRoles(saved, null, RoleAssignmentReason.NEW_EMPLOYEE);
        return saved.getId();
    }
}
