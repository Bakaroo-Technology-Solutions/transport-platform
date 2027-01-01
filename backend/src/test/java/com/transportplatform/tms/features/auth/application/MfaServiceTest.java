package com.transportplatform.tms.features.auth.application;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import com.transportplatform.tms.features.auth.domain.AppUser;
import com.transportplatform.tms.features.role.application.EffectivePermissionService;
import java.time.Clock;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import org.junit.jupiter.api.Test;

class MfaServiceTest {
    @Test void matchesRfc6238Sha1VectorsWithSixDigitTruncation() {
        byte[] key="12345678901234567890".getBytes(StandardCharsets.US_ASCII);
        long[] seconds={59,1111111109L,1111111111L,1234567890L,2000000000L,20000000000L};
        String[] expected={"287082","081804","050471","005924","279037","353130"};
        for(int i=0;i<seconds.length;i++) assertEquals(expected[i],MfaService.totp(key,seconds[i]/30));
    }

    @Test void privilegedMfaRequirementUsesEffectivePermissionsNotStaffRoleNames() {
        EffectivePermissionService permissions = mock(EffectivePermissionService.class);
        AuthFlowProperties policy = new AuthFlowProperties();
        policy.setRequireMfaForPrivilegedAccounts(true);
        MfaService service = new MfaService(
                mock(com.transportplatform.tms.features.auth.domain.AppUserRepository.class),
                mock(com.transportplatform.tms.common.security.CurrentAuthenticatedUserService.class),
                mock(org.springframework.security.crypto.password.PasswordEncoder.class),
                mock(AuthSessionService.class),
                mock(com.transportplatform.tms.features.audit.application.AuditLogService.class),
                policy, permissions, Clock.systemUTC(), "");
        AppUser user = new AppUser();
        org.springframework.test.util.ReflectionTestUtils.setField(user, "id", 7L);
        user.setTenantId("tenant-a");
        when(permissions.resolvePermissionKeys(7L, "tenant-a")).thenReturn(Set.of("INVOICE_VOID"));

        assertTrue(service.required(user));

        when(permissions.resolvePermissionKeys(7L, "tenant-a")).thenReturn(Set.of("RIDE_VIEW"));
        assertFalse(service.required(user));
    }
}
