package com.transportplatform.tms.common.security;

import com.transportplatform.tms.features.auth.domain.RoleName;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import java.util.Collection;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

public record AuthenticatedUser(
        Long id,
        String tenantId,
        String username,
        String firstName,
        String lastName,
        String password,
        boolean enabled,
        boolean accountNonLocked,
        boolean mustChangePassword,
        Collection<? extends GrantedAuthority> authorities, long securityVersion) implements UserDetails {

    public AuthenticatedUser(Long id, String tenantId, String username, String firstName, String lastName,
            String password, boolean enabled, boolean accountNonLocked, boolean mustChangePassword,
            Collection<? extends GrantedAuthority> authorities) {
        this(id, tenantId, username, firstName, lastName, password, enabled, accountNonLocked,
                mustChangePassword, authorities, 0L);
    }

    public String displayName() {
        String fullName = ((firstName == null ? "" : firstName.trim()) + " "
                + (lastName == null ? "" : lastName.trim())).trim();
        return fullName.isBlank() ? username : fullName;
    }

    public boolean isPlatformAdmin() {
        return hasIdentityRole(RoleName.ROLE_PLATFORM_ADMIN);
    }

    public boolean hasIdentityRole(RoleName role) {
        return authorities.stream()
                .anyMatch(authority -> role.name().equals(authority.getAuthority()));
    }

    public boolean hasPermission(TransportPermission permission) {
        String expected = "PERMISSION_" + permission.name();
        return authorities.stream().anyMatch(authority -> expected.equals(authority.getAuthority()));
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getPassword() {
        return password;
    }

    @Override
    public String getUsername() {
        return username;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return accountNonLocked;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return enabled;
    }
}
