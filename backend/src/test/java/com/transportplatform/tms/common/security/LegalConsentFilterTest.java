package com.transportplatform.tms.common.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import tools.jackson.databind.ObjectMapper;
import com.transportplatform.tms.features.legal.application.LegalConsentService;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

class LegalConsentFilterTest {
    private final LegalConsentService consentService = mock(LegalConsentService.class);
    private final LegalConsentFilter filter = new LegalConsentFilter(
            consentService, new RestAccessDeniedHandler(new ObjectMapper()));
    private final AuthenticatedUser user = new AuthenticatedUser(
            7L, "tenant-a", "user@example.test", "Test", "User", "", true, true, false, List.of());

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void blocksWorkspaceRequestsUntilBothCurrentDocumentsAreAccepted() throws Exception {
        when(consentService.hasAcceptedCurrentDocuments(7L)).thenReturn(false);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(user, null, List.of()));
        var response = new MockHttpServletResponse();

        filter.doFilter(new MockHttpServletRequest("GET", "/company/users"), response,
                (request, result) -> fail("Unaccepted users must not reach workspace APIs"));

        assertEquals(403, response.getStatus());
        assertTrue(response.getContentAsString().contains("ACCEPT_LEGAL_TERMS"));
        verify(consentService).hasAcceptedCurrentDocuments(7L);
    }

    @Test
    void permitsConsentEndpointsBeforeAcceptance() throws Exception {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(user, null, List.of()));
        var response = new MockHttpServletResponse();

        filter.doFilter(new MockHttpServletRequest("GET", "/v1/legal/consents/status"), response,
                (request, result) -> ((jakarta.servlet.http.HttpServletResponse) result).setStatus(204));

        assertEquals(204, response.getStatus());
        verifyNoInteractions(consentService);
    }

    @Test
    void doesNotRequireConsentFromPlatformAdministrators() throws Exception {
        var platformAdmin = new AuthenticatedUser(
                8L, null, "admin@example.test", "Platform", "Admin", "", true, true, false,
                List.of(new SimpleGrantedAuthority("ROLE_PLATFORM_ADMIN")));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(platformAdmin, null, platformAdmin.authorities()));
        var response = new MockHttpServletResponse();

        filter.doFilter(new MockHttpServletRequest("GET", "/platform/legal-documents"), response,
                (request, result) -> ((jakarta.servlet.http.HttpServletResponse) result).setStatus(204));

        assertEquals(204, response.getStatus());
        verifyNoInteractions(consentService);
    }
}
