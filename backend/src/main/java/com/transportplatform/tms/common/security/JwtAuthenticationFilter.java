package com.transportplatform.tms.common.security;

import com.transportplatform.tms.common.tenant.TenantContext;
import com.transportplatform.tms.features.auth.domain.AppUserRepository;
import com.transportplatform.tms.features.tenant.domain.TenantRepository;
import com.transportplatform.tms.features.tenant.domain.TenantStatus;
import com.transportplatform.tms.features.role.application.EffectivePermissionService;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Set;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    @org.springframework.beans.factory.annotation.Autowired
    @org.springframework.context.annotation.Lazy
    private com.transportplatform.tms.features.auth.application.MfaService mfa;

    private final JwtService jwtService;
    private final TenantRepository tenantRepository;
    private final AppUserRepository appUserRepository;
    private final EffectivePermissionService effectivePermissionService;
    private final com.transportplatform.tms.common.tenant.TenantProperties tenantProperties;
    private final RestAccessDeniedHandler deniedHandler;

    @org.springframework.beans.factory.annotation.Autowired
    public JwtAuthenticationFilter(JwtService jwtService,
            TenantRepository tenantRepository,
            AppUserRepository appUserRepository,
            EffectivePermissionService effectivePermissionService,
            com.transportplatform.tms.common.tenant.TenantProperties tenantProperties, RestAccessDeniedHandler deniedHandler) {
        this.jwtService = jwtService;
        this.tenantRepository = tenantRepository;
        this.appUserRepository = appUserRepository;
        this.effectivePermissionService = effectivePermissionService;
        this.tenantProperties = tenantProperties; this.deniedHandler = deniedHandler;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        // Refresh authenticates its own cookie/mobile token and validates browser origin.
        // A stale/restricted access token must not prevent that credential from being checked.
        return "POST".equalsIgnoreCase(request.getMethod())
            && "/v1/auth/refresh".equals(request.getRequestURI().substring(request.getContextPath().length()));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        TenantContext.clear();
        String authorization = request.getHeader("Authorization");
        if (!StringUtils.hasText(authorization) || !authorization.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = authorization.substring(7);

        try {
            JwtClaims claims = jwtService.parseAccessToken(token);
            var storedUser = appUserRepository.findById(claims.userId()).orElse(null);
            if (storedUser == null
                    || !storedUser.isActiveForLogin() || storedUser.isTemporaryPasswordExpired(java.time.Instant.now())
                    || !storedUser.getEmail().equalsIgnoreCase(claims.subject())
                    || !java.util.Objects.equals(storedUser.getTenantId(), claims.tenantId())
                    || claims.securityVersion() != storedUser.getSecurityVersion()
                    || !java.util.Objects.equals(claims.roles(), storedUser.getRoles().stream()
                            .map(Enum::name).collect(java.util.stream.Collectors.toSet()))
                    || (storedUser.getPasswordChangedAt() != null
                            && claims.issuedAt().isBefore(storedUser.getPasswordChangedAt().truncatedTo(java.time.temporal.ChronoUnit.SECONDS)))) {
                SecurityContextHolder.clearContext();
                TenantContext.clear();
                filterChain.doFilter(request, response);
                return;
            }
            Set<String> effectivePermissionKeys = effectivePermissionService.resolvePermissionKeys(
                    storedUser.getId(), storedUser.getTenantId());
            boolean platformRole = storedUser.getRoles()
                    .contains(com.transportplatform.tms.features.auth.domain.RoleName.ROLE_PLATFORM_ADMIN);
            boolean platformPermissionAccount = storedUser.getTenantId() == null
                    && effectivePermissionKeys.contains("PLATFORM_TENANT_VIEW");
            if ((platformRole && (StringUtils.hasText(storedUser.getTenantId()) || storedUser.getRoles().size() != 1))
                    || (!platformRole && !platformPermissionAccount && !StringUtils.hasText(storedUser.getTenantId()))) {
                SecurityContextHolder.clearContext(); filterChain.doFilter(request, response); return;
            }
            if (claims.tenantId() != null && !claims.tenantId().isBlank()
                    && tenantRepository.findById(claims.tenantId())
                            .map(tenant -> tenant.getStatus() != TenantStatus.ACTIVE)
                            .orElse(true)) {
                SecurityContextHolder.clearContext();
                TenantContext.clear();
                filterChain.doFilter(request, response);
                return;
            }
            String requestedTenant = request.getHeader(tenantProperties.getHeaderName());
            if (requestedTenant != null && !requestedTenant.isBlank()
                    && !java.util.Objects.equals(requestedTenant.trim(), storedUser.getTenantId())) {
                deniedHandler.handle(request, response, new org.springframework.security.access.AccessDeniedException("Tenant mismatch"));
                return;
            }
            List<SimpleGrantedAuthority> authorities = new java.util.ArrayList<>(storedUser.getRoles().stream()
                    .map(role -> new SimpleGrantedAuthority(role.name()))
                    .toList());
            effectivePermissionKeys.stream()
                    .map(permissionKey -> new SimpleGrantedAuthority("PERMISSION_" + permissionKey))
                    .forEach(authorities::add);
            AuthenticatedUser user = new AuthenticatedUser(
                    claims.userId(),
                    storedUser.getTenantId(),
                    storedUser.getEmail(),
                    storedUser.getFirstName(),
                    storedUser.getLastName(),
                    "",
                    true,
                    true,
                    storedUser.isMustChangePassword(),
                    authorities, storedUser.getSecurityVersion());
            UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(user, null,
                    List.copyOf(user.getAuthorities()));
            SecurityContextHolder.getContext().setAuthentication(authentication);
            String endpoint = request.getRequestURI().substring(request.getContextPath().length());
            boolean legalConsentEndpoint = java.util.Set.of("/v1/legal/documents/current",
                    "/v1/legal/consents/status", "/v1/legal/consents").contains(endpoint);
            if (user.mustChangePassword() && !java.util.Set.of("/v1/auth/change-password", "/v1/auth/logout",
                    "/v1/auth/status", "/runtime/tenant-branding").contains(endpoint) && !legalConsentEndpoint) {
                deniedHandler.handle(request, response, new org.springframework.security.access.AccessDeniedException("Password change required"));
                return;
            }
            if (mfa.required(storedUser) && storedUser.getMfaSecret() == null
                && !java.util.Set.of("/v1/auth/mfa", "/v1/auth/mfa/setup", "/v1/auth/mfa/activate", "/v1/auth/logout", "/v1/auth/status", "/v1/auth/change-password").contains(endpoint)
                && !legalConsentEndpoint) {
                deniedHandler.handle(request, response, new org.springframework.security.access.AccessDeniedException("MFA enrollment required"));
                return;
            }
            if (storedUser.getTenantId() != null && !storedUser.getTenantId().isBlank()) {
                TenantContext.setTenantId(storedUser.getTenantId());
            }
        } catch (JwtException | IllegalArgumentException ignored) {
            SecurityContextHolder.clearContext();
            TenantContext.clear();
        }

        try { filterChain.doFilter(request, response); } finally { TenantContext.clear(); }
    }
}
