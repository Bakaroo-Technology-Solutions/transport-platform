package com.transportplatform.tms.features.notification.domain;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PortalPushDeviceTokenRepository extends JpaRepository<PortalPushDeviceToken, Long> {

    Optional<PortalPushDeviceToken> findByTenantIdAndPushToken(String tenantId, String pushToken);

    boolean existsByPushToken(String pushToken);

    List<PortalPushDeviceToken> findAllByTenantIdAndAppUserIdAndStatus(
            String tenantId,
            Long appUserId,
            PortalPushDeviceTokenStatus status);

    Optional<PortalPushDeviceToken> findByTenantIdAndAppUserIdAndPushToken(
            String tenantId,
            Long appUserId,
            String pushToken);

    Optional<PortalPushDeviceToken> findByIdAndTenantIdAndAppUserId(Long id, String tenantId, Long appUserId);
}
