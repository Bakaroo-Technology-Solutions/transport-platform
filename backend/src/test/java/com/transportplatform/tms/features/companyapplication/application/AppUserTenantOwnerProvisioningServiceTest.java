package com.transportplatform.tms.features.companyapplication.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.features.auth.domain.AppUser;
import com.transportplatform.tms.features.auth.domain.AppUserRepository;
import com.transportplatform.tms.features.auth.domain.RoleName;
import com.transportplatform.tms.features.auth.domain.UserStatus;
import com.transportplatform.tms.features.role.application.StaffRbacService;
import com.transportplatform.tms.features.role.domain.RoleAssignmentReason;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AppUserTenantOwnerProvisioningServiceTest {

    @Mock AppUserRepository appUserRepository;
    @Mock PasswordEncoder passwordEncoder;
    @Mock StaffRbacService staffRbacService;
    @InjectMocks AppUserTenantOwnerProvisioningService service;
    @org.junit.jupiter.api.BeforeEach void injectPolicy() {
        org.springframework.test.util.ReflectionTestUtils.setField(service,"temporaryPasswordClock",java.time.Clock.systemUTC());
        org.springframework.test.util.ReflectionTestUtils.setField(service, "entitlements", org.mockito.Mockito.mock(com.transportplatform.tms.features.saas.application.TenantEntitlementService.class));
    }

    @Test
    void provisionsOwnerWithoutAnAdminSuppliedPassword() {
        when(passwordEncoder.encode(org.mockito.ArgumentMatchers.anyString())).thenReturn("encoded");
        when(appUserRepository.save(any(AppUser.class))).thenAnswer(invocation -> invocation.getArgument(0));

        service.provisionOwner("tenant-1", " Owner@Example.com ");

        ArgumentCaptor<AppUser> captor = ArgumentCaptor.forClass(AppUser.class);
        verify(appUserRepository).save(captor.capture());
        AppUser owner = captor.getValue();
        assertEquals("tenant-1", owner.getTenantId());
        assertEquals("owner@example.com", owner.getEmail());
        assertEquals("encoded", owner.getPasswordHash());
        assertEquals(UserStatus.ACTIVE, owner.getStatus());
        org.junit.jupiter.api.Assertions.assertTrue(owner.isMustChangePassword());
        assertEquals(java.util.Set.of(RoleName.ROLE_TENANT_ADMIN), owner.getRoles());
        verify(staffRbacService).synchronizeLegacyRoles(any(AppUser.class), org.mockito.ArgumentMatchers.isNull(),
                org.mockito.ArgumentMatchers.eq(RoleAssignmentReason.NEW_EMPLOYEE));
        ArgumentCaptor<String> password = ArgumentCaptor.forClass(String.class);
        verify(passwordEncoder).encode(password.capture());
        assertEquals(43, password.getValue().length());
    }
}
