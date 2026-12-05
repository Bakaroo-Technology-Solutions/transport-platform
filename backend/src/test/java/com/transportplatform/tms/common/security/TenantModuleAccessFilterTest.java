package com.transportplatform.tms.common.security;
import com.transportplatform.tms.features.saas.application.TenantModulePolicy;
import com.transportplatform.tms.common.exception.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import java.util.List;
import java.time.Clock;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;
class TenantModuleAccessFilterTest {
    @Test
    void accountDeletionRemainsAvailableWhenSubscriptionAccessIsUnavailable() {
        var db = mock(org.springframework.jdbc.core.JdbcTemplate.class);
        var entitlements = new com.transportplatform.tms.features.saas.application.TenantEntitlementService(db, Clock.systemUTC());
        var principal = new AuthenticatedUser(7L, "tenant-a", "rider@example.test", "Rider", "User", "",
                true, true, false, List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_RIDER")));

        assertDoesNotThrow(() -> entitlements.requireRequestAccess(principal, "DELETE", "/v1/auth/account"));
        verifyNoInteractions(db);
    }

    @Test
    void legalConsentEndpointsRemainAvailableWhenSubscriptionAccessIsUnavailable() {
        var db = mock(org.springframework.jdbc.core.JdbcTemplate.class);
        var entitlements = new com.transportplatform.tms.features.saas.application.TenantEntitlementService(db, Clock.systemUTC());
        var principal = new AuthenticatedUser(7L, "tenant-a", "admin@example.test", "Admin", "User", "",
                true, true, false, List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_TENANT_ADMIN")));

        assertDoesNotThrow(() -> entitlements.requireRequestAccess(principal, "GET", "/v1/legal/documents/current"));
        assertDoesNotThrow(() -> entitlements.requireRequestAccess(principal, "GET", "/v1/legal/consents/status"));
        assertDoesNotThrow(() -> entitlements.requireRequestAccess(principal, "POST", "/v1/legal/consents"));
        verifyNoInteractions(db);
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"/company/drivers","/company/dispatch","/company/invoices","/portal/driver/rides/1","/portal/rider/rides/1","/notifications","/runtime/tenant-capabilities"})
    void unavailableSubscriptionBlocksExistingAuthenticatedSessionForEveryModule(String path) throws Exception {
        var policy=mock(TenantModulePolicy.class);
        var access=mock(com.transportplatform.tms.features.saas.application.TenantEntitlementService.class);
        doThrow(new ApiException(ErrorCode.FORBIDDEN,HttpStatus.FORBIDDEN,"expired")).when(access).requireRequestAccess(any(),any(),any());
        var filter=new TenantModuleAccessFilter(policy,new RestAccessDeniedHandler(new ObjectMapper().findAndRegisterModules()));
        org.springframework.test.util.ReflectionTestUtils.setField(filter,"entitlements",access);
        var principal=new AuthenticatedUser(7L,"tenant-a","test@example.test","A","User","",true,true,false,List.of());
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(principal,null,List.of()));
        try {
            var response=new MockHttpServletResponse();
            filter.doFilter(new MockHttpServletRequest("GET",path),response,(a,b)->fail("Subscription denial must stop API access"));
            assertEquals(403,response.getStatus());
            assertTrue(response.getContentAsString().contains("Subscription access is unavailable"));
            verifyNoInteractions(policy);
        } finally { SecurityContextHolder.clearContext(); }
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"/company/%69nvoices/9", "/company/credit-notes/9/apply", "/company/credit-notes/9/void", "/company/driver-payouts", "/company/drivers/9/payouts", "/company/driver-earnings/9/approve"})
    void encodedApiPathAndFinancialAdjustmentsEnforceModulePolicy(String path) throws Exception {
        var policy = mock(TenantModulePolicy.class);
        doThrow(new ApiException(ErrorCode.FORBIDDEN,HttpStatus.FORBIDDEN,"disabled")).when(policy).requireEnabled("tenant-a","BILLING");
        var principal = new AuthenticatedUser(7L,"tenant-a","a@example.test","A","User","",true,true,false,List.of());
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(principal,null,List.of()));
        try {
            var req = new MockHttpServletRequest("POST", path); req.addHeader("X-Tenant-Id","tenant-b");
            var res = new MockHttpServletResponse();
            var filter = new TenantModuleAccessFilter(policy,new RestAccessDeniedHandler(new ObjectMapper().findAndRegisterModules()));
            org.springframework.test.util.ReflectionTestUtils.setField(filter,"entitlements",mock(com.transportplatform.tms.features.saas.application.TenantEntitlementService.class));
            filter.doFilter(req,res,(a,b)->fail("Disabled module must not reach the controller"));
            assertEquals(403,res.getStatus()); verify(policy).requireEnabled("tenant-a","BILLING");
        } finally { SecurityContextHolder.clearContext(); }
    }
}
