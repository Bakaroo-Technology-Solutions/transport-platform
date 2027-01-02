package com.transportplatform.tms.features.riderguardianportal.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.transportplatform.tms.features.riderguardianportal.application.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.authorization.method.AuthorizationManagerBeforeMethodInterceptor;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;

class AssignmentOnlyPortalTest {
    @AfterEach void clearSecurity() { SecurityContextHolder.clearContext(); }
    @Test void riderAndGuardianBookingRequestsReachTenantPolicyEnforcement() {
        var service = mock(RiderGuardianPortalService.class);
        var bookings = mock(PortalBookingIdempotencyService.class);
        var factory = new ProxyFactory(new RiderGuardianPortalController(service, bookings));
        factory.setProxyTargetClass(true);
        factory.addAdvice(AuthorizationManagerBeforeMethodInterceptor.preAuthorize());
        var controller = (RiderGuardianPortalController) factory.getProxy();
        for (String role : new String[]{"ROLE_RIDER", "ROLE_GUARDIAN"}) {
            String permission = role.equals("ROLE_RIDER")
                    ? "PERMISSION_RIDER_PORTAL_BOOKING_CREATE"
                    : "PERMISSION_GUARDIAN_PORTAL_BOOKING_CREATE";
            SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("portal-user", "",
                    AuthorityUtils.createAuthorityList(role, permission)));
            assertDoesNotThrow(() -> controller.createRide(null, "request-key"));
        }
        verify(bookings, times(2)).create(null, "request-key");
        verifyNoInteractions(service);
    }

    @Test void bookingRequestRequiresItsPortalPermission() {
        var service = mock(RiderGuardianPortalService.class);
        var bookings = mock(PortalBookingIdempotencyService.class);
        var factory = new ProxyFactory(new RiderGuardianPortalController(service, bookings));
        factory.setProxyTargetClass(true);
        factory.addAdvice(AuthorizationManagerBeforeMethodInterceptor.preAuthorize());
        var controller = (RiderGuardianPortalController) factory.getProxy();
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("portal-user", "",
                AuthorityUtils.createAuthorityList("ROLE_RIDER")));

        assertThrows(AccessDeniedException.class, () -> controller.createRide(null, "request-key"));
        verifyNoInteractions(bookings, service);
    }
}
