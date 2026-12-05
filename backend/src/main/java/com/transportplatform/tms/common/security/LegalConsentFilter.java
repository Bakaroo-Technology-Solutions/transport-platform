package com.transportplatform.tms.common.security;

import com.transportplatform.tms.features.legal.application.LegalConsentService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.UrlPathHelper;

@Component
public class LegalConsentFilter extends OncePerRequestFilter {
    private final LegalConsentService legalConsentService;
    private final RestAccessDeniedHandler deniedHandler;

    public LegalConsentFilter(LegalConsentService legalConsentService, RestAccessDeniedHandler deniedHandler) {
        this.legalConsentService = legalConsentService;
        this.deniedHandler = deniedHandler;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.isAuthenticated()
                && authentication.getPrincipal() instanceof AuthenticatedUser user
                && !user.isPlatformAdmin()
                && !isAllowed(request)
                && !legalConsentService.hasAcceptedCurrentDocuments(user.id())) {
            deniedHandler.handle(request, response, new AccessDeniedException("Legal consent required"));
            return;
        }
        chain.doFilter(request, response);
    }

    private boolean isAllowed(HttpServletRequest request) {
        String path = UrlPathHelper.defaultInstance.getPathWithinApplication(request);
        String method = request.getMethod();
        if ("GET".equals(method) && (path.equals("/v1/legal/documents/current")
                || path.equals("/v1/legal/consents/status")
                || path.equals("/v1/auth/status")
                || path.equals("/runtime/tenant-branding")
                || path.equals("/runtime/tenant-capabilities"))) return true;
        if ("POST".equals(method) && (path.equals("/v1/legal/consents")
                || path.equals("/v1/auth/login")
                || path.equals("/v1/auth/refresh")
                || path.equals("/v1/auth/logout")
                || path.equals("/v1/auth/change-password")
                || path.equals("/v1/auth/forgot-password")
                || path.equals("/v1/auth/reset-password")
                || path.equals("/v1/auth/verify-email")
                || path.equals("/v1/auth/resend-verification")
                || path.equals("/v1/auth/verify-application-email")
                || path.equals("/v1/auth/resend-application-verification")
                || path.startsWith("/v1/auth/mfa/"))) return true;
        return ("GET".equals(method) && path.equals("/v1/auth/mfa"))
                || ("DELETE".equals(method) && path.equals("/v1/auth/account"));
    }
}
