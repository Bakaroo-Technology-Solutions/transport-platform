package com.transportplatform.tms.features.notification.application;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.notification.domain.PortalPushDeviceToken;
import com.transportplatform.tms.features.notification.domain.PortalPushDeviceTokenPlatform;
import com.transportplatform.tms.features.notification.domain.PortalPushDeviceTokenRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.never;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

class PortalPushDeviceTokenServiceTest {
    @Test
    void registrationLooksUpTokensOnlyWithinAuthenticatedTenant() {
        var repository = mock(PortalPushDeviceTokenRepository.class);
        var currentUser = mock(CurrentAuthenticatedUserService.class);
        when(currentUser.requireCurrentUser()).thenReturn(new AuthenticatedUser(17L, "tenant-a", "rider@example.com",
                "Rider", "One", "secret", true, true, false,
                List.of(new SimpleGrantedAuthority("ROLE_RIDER"))));
        when(repository.findByTenantIdAndPushToken("tenant-a", "shared-token")).thenReturn(Optional.empty());
        var service = new PortalPushDeviceTokenService(repository, currentUser,
                Clock.fixed(Instant.parse("2026-12-12T12:00:00Z"), ZoneOffset.UTC));

        service.registerCurrentUserToken(" shared-token ", "ios");

        var saved = org.mockito.ArgumentCaptor.forClass(PortalPushDeviceToken.class);
        verify(repository).findByTenantIdAndPushToken("tenant-a", "shared-token");
        verify(repository).saveAndFlush(saved.capture());
        assertEquals("tenant-a", saved.getValue().getTenantId());
        assertEquals(17L, saved.getValue().getAppUserId());
        assertEquals(PortalPushDeviceTokenPlatform.IOS, saved.getValue().getPlatform());
    }

    @Test
    void tokenOwnedByAnotherTenantReturnsConflictWithoutReassignment() {
        var repository = mock(PortalPushDeviceTokenRepository.class);
        var currentUser = mock(CurrentAuthenticatedUserService.class);
        when(currentUser.requireCurrentUser()).thenReturn(new AuthenticatedUser(17L, "tenant-a", "rider@example.com",
                "Rider", "One", "secret", true, true, false,
                List.of(new SimpleGrantedAuthority("ROLE_RIDER"))));
        when(repository.findByTenantIdAndPushToken("tenant-a", "shared-token")).thenReturn(Optional.empty());
        when(repository.existsByPushToken("shared-token")).thenReturn(true);
        var service = new PortalPushDeviceTokenService(repository, currentUser, Clock.systemUTC());

        var exception = assertThrows(com.transportplatform.tms.common.exception.ApiException.class,
                () -> service.registerCurrentUserToken("shared-token", "ios"));

        assertEquals("RESOURCE_CONFLICT", exception.getErrorCode().name());
        verify(repository, never()).saveAndFlush(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void concurrentDuplicateTokenInsertReturnsConflict() {
        var repository = mock(PortalPushDeviceTokenRepository.class);
        var currentUser = mock(CurrentAuthenticatedUserService.class);
        when(currentUser.requireCurrentUser()).thenReturn(new AuthenticatedUser(17L, "tenant-a", "rider@example.com",
                "Rider", "One", "secret", true, true, false,
                List.of(new SimpleGrantedAuthority("ROLE_RIDER"))));
        when(repository.findByTenantIdAndPushToken("tenant-a", "shared-token")).thenReturn(Optional.empty());
        org.mockito.Mockito.doThrow(new org.springframework.dao.DataIntegrityViolationException("duplicate token"))
                .when(repository).saveAndFlush(org.mockito.ArgumentMatchers.any(PortalPushDeviceToken.class));
        var service = new PortalPushDeviceTokenService(repository, currentUser, Clock.systemUTC());

        var exception = assertThrows(com.transportplatform.tms.common.exception.ApiException.class,
                () -> service.registerCurrentUserToken("shared-token", "ios"));

        assertEquals("RESOURCE_CONFLICT", exception.getErrorCode().name());
    }
}
