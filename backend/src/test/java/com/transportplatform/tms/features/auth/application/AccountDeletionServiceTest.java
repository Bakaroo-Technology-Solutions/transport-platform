package com.transportplatform.tms.features.auth.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.audit.application.AuditLogCommand;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AccountDeletionServiceTest {
    @Mock private JdbcTemplate db;
    @Mock private CurrentAuthenticatedUserService users;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private AuditLogService audit;
    @Mock private Clock clock;

    private AccountDeletionService service;

    @BeforeEach
    void setUp() {
        service = new AccountDeletionService(db, users, passwordEncoder, audit, clock);
        when(users.requireCurrentUser()).thenReturn(new AuthenticatedUser(
                42L,
                "tenant-a",
                "rider@example.test",
                "Taylor",
                "Rider",
                "password-hash",
                true,
                true,
                false,
                List.of(new SimpleGrantedAuthority("ROLE_RIDER"))));
    }

    @Test
    void deletesMobileAccountAccessAndAnonymizesLoginIdentity() {
        when(db.queryForMap(anyString(), eq(42L))).thenReturn(Map.of("tenant_id", "tenant-a", "status", "ACTIVE"));
        when(db.queryForList(anyString(), eq(String.class), eq(42L))).thenReturn(List.of("ROLE_RIDER"));
        when(passwordEncoder.encode(anyString())).thenReturn("unusable-password-hash");
        when(clock.instant()).thenReturn(Instant.parse("2026-12-04T12:00:00Z"));

        service.deleteCurrentAccount();

        verify(db).update(startsWith("DELETE FROM portal_user_scopes"), eq(42L));
        verify(db).update(startsWith("DELETE FROM portal_push_device_tokens"), eq(42L));
        verify(db).update(startsWith("DELETE FROM auth_refresh_sessions"), eq(42L));
        verify(db).update(startsWith("DELETE FROM user_roles"), eq(42L));
        verify(db).update(startsWith("UPDATE app_users SET email=?"), any(), eq("unusable-password-hash"), any(), eq(42L));
        verify(audit).record(any(AuditLogCommand.class));
    }

    @Test
    void doesNotAllowSelfDeletionForAdministrativeAccounts() {
        when(db.queryForMap(anyString(), eq(42L))).thenReturn(Map.of("tenant_id", "tenant-a", "status", "ACTIVE"));
        when(db.queryForList(anyString(), eq(String.class), eq(42L))).thenReturn(List.of("ROLE_TENANT_ADMIN"));

        ApiException error = assertThrows(ApiException.class, service::deleteCurrentAccount);

        assertEquals(403, error.getStatus().value());
        verify(db, never()).update(anyString(), any(Object[].class));
        verify(audit, never()).record(any());
    }
}
