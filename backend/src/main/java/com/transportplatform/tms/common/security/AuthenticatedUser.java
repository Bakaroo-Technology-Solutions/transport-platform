package com.transportplatform.tms.common.security;

import com.transportplatform.tms.features.auth.domain.RoleName;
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
        return authorities.stream()
                .anyMatch(authority -> RoleName.ROLE_PLATFORM_ADMIN.name().equals(authority.getAuthority()));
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
