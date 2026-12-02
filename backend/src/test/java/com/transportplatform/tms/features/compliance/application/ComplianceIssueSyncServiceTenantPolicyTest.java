package com.transportplatform.tms.features.compliance.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.features.compliance.domain.ComplianceIssueRepository;
import com.transportplatform.tms.features.driver.application.DriverComplianceSummaryService;
import com.transportplatform.tms.features.driver.domain.Driver;
import com.transportplatform.tms.features.driver.domain.DriverDocumentRepository;
import com.transportplatform.tms.features.driver.domain.DriverDocumentType;
import com.transportplatform.tms.features.driver.domain.DriverRepository;
import com.transportplatform.tms.features.notification.application.NotificationEventService;
import com.transportplatform.tms.features.vehicle.application.VehicleComplianceSummaryService;
import com.transportplatform.tms.features.vehicle.domain.VehicleDocumentRepository;
import com.transportplatform.tms.features.vehicle.domain.VehicleRepository;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class ComplianceIssueSyncServiceTenantPolicyTest {

    @Test
    void missingDriverDocumentsUseTheTenantRequiredDocumentPolicy() {
        var summary = mock(DriverComplianceSummaryService.class);
        var driver = new Driver();
        driver.setTenantId("tenant-a");
        driver.setDriverCode("DR-1");
        driver.setFirstName("Taylor");
        driver.setLastName("Jordan");
        ReflectionTestUtils.setField(driver, "id", 1L);
        LocalDate today = LocalDate.of(2026, 4, 1);
        when(summary.qualificationIssues(driver, List.of(), today)).thenReturn(Set.of());
        when(summary.getRequiredDocumentTypes("tenant-a")).thenReturn(Set.of(DriverDocumentType.DRIVER_LICENSE));
        var service = new ComplianceIssueSyncService(
                mock(ComplianceIssueRepository.class),
                mock(DriverRepository.class),
                mock(DriverDocumentRepository.class),
                summary,
                mock(VehicleRepository.class),
                mock(VehicleDocumentRepository.class),
                mock(VehicleComplianceSummaryService.class),
                mock(NotificationEventService.class),
                Clock.systemUTC());

        List<?> candidates = ReflectionTestUtils.invokeMethod(
                service, "deriveDriverCandidates", driver, List.of(), today, today.plusDays(30));

        assertEquals(1, candidates.size());
        verify(summary).getRequiredDocumentTypes("tenant-a");
        verify(summary, never()).getRequiredDocumentTypes();
    }
}
