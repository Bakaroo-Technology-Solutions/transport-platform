package com.transportplatform.tms.features.settings.application;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.driver.domain.DriverDocumentType;
import com.transportplatform.tms.features.notification.domain.NotificationChannel;
import com.transportplatform.tms.features.organization.domain.ServiceType;
import com.transportplatform.tms.features.report.domain.ReportType;
import com.transportplatform.tms.features.ride.domain.RideBillingType;
import com.transportplatform.tms.features.ride.domain.RidePurpose;
import com.transportplatform.tms.features.saas.application.TenantFeatureResolutionService;
import com.transportplatform.tms.features.settings.api.request.TenantServiceConfigurationRequest;
import com.transportplatform.tms.features.settings.domain.FundingSource;
import com.transportplatform.tms.features.settings.domain.TenantApplicationModule;
import com.transportplatform.tms.features.settings.domain.RiderInformationField;
import com.transportplatform.tms.features.settings.domain.TenantServiceConfiguration;
import com.transportplatform.tms.features.settings.domain.TenantServiceConfigurationRepository;
import com.transportplatform.tms.features.settings.domain.TenantServiceProfile;
import com.transportplatform.tms.features.tenant.domain.TenantRepository;
import com.transportplatform.tms.features.rider.domain.Rider;
import com.transportplatform.tms.common.exception.ApiException;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;

class TenantServiceConfigurationServiceTest {

    @Test
    void missingProfilePreservesLegacyDefaultsAndSavedModulePreferencesStayTenantScoped() {
        var repository = mock(TenantServiceConfigurationRepository.class);
        var saved = new TenantServiceConfiguration();
        saved.setTenantId("tenant-a");
        saved.setConfigurationJson("{\"enabledModules\":[\"DISPATCH\"]}");
        when(repository.findById("tenant-a")).thenReturn(Optional.of(saved));
        when(repository.findById("tenant-b")).thenReturn(Optional.empty());
        var service = new TenantServiceConfigurationService(
                mock(com.transportplatform.tms.common.security.CurrentAuthenticatedUserService.class),
                mock(TenantRepository.class),
                repository,
                mock(TenantFeatureResolutionService.class),
                mock(AuditLogService.class),
                new ObjectMapper());

        assertFalse(service.isModuleEnabled("tenant-a", TenantApplicationModule.REPORTS));
        assertTrue(service.isModuleEnabled("tenant-a", TenantApplicationModule.DISPATCH));
        assertTrue(service.isModuleEnabled("tenant-b", TenantApplicationModule.REPORTS));
        assertFalse(service.getConfiguration("tenant-b").bookingPolicy().riderSelfServiceBooking());
        assertFalse(service.getConfiguration("tenant-b").bookingPolicy().guardianBooking());
        assertTrue(service.getConfiguration("tenant-b").bookingPolicy().dispatcherCreatedBooking());
    }

    @Test
    void configuredBookingPolicyRejectsDisabledDispatcherAndHolidayTrips() throws Exception {
        var repository = mock(TenantServiceConfigurationRepository.class);
        var saved = new TenantServiceConfiguration();
        saved.setTenantId("tenant-a");
        var objectMapper = new ObjectMapper().findAndRegisterModules();
        saved.setConfigurationJson(objectMapper.writeValueAsString(new TenantServiceConfigurationRequest(
                TenantServiceProfile.MEDICAID_NEMT,
                Set.of(TenantApplicationModule.DISPATCH, TenantApplicationModule.PORTAL_RIDER_GUARDIAN),
                new TenantServiceConfigurationRequest.BookingPolicy(false, false, false, true, true),
                Set.of(ServiceType.NEMT),
                Set.of(FundingSource.MEDICAID),
                Set.of(RiderInformationField.DATE_OF_BIRTH),
                Set.of(RidePurpose.DIALYSIS),
                Set.of(RideBillingType.CONTRACT),
                List.of(new TenantServiceConfigurationRequest.OperatingHours(
                        DayOfWeek.MONDAY, LocalTime.of(8, 0), LocalTime.of(17, 0))),
                List.of(new TenantServiceConfigurationRequest.HolidayEntry(
                        LocalDate.of(2026, 4, 6), "Tenant holiday")),
                Set.of(NotificationChannel.IN_APP),
                Set.of(DriverDocumentType.DRIVER_LICENSE),
                Set.of(ReportType.RIDE))));
        when(repository.findById("tenant-a")).thenReturn(Optional.of(saved));
        var service = new TenantServiceConfigurationService(
                mock(com.transportplatform.tms.common.security.CurrentAuthenticatedUserService.class),
                mock(TenantRepository.class),
                repository,
                mock(TenantFeatureResolutionService.class),
                mock(AuditLogService.class),
                objectMapper);

        assertThrows(ApiException.class, () -> service.validateRidePolicy(
                "tenant-a", ServiceType.NEMT, RidePurpose.DIALYSIS, FundingSource.MEDICAID,
                RideBillingType.CONTRACT, true, true));
        assertThrows(ApiException.class, () -> service.validateSchedule(
                "tenant-a", new TenantServiceConfigurationService.LocalDateTimePair(
                        LocalDate.of(2026, 4, 6).atTime(9, 0))));
        assertThrows(ApiException.class, () -> service.validateMedicaidEligibility(
                "tenant-a", ServiceType.NEMT, new Rider(), LocalDate.of(2026, 4, 7)));
        assertThrows(ApiException.class, () -> service.validateRiderInformation("tenant-a", new Rider()));
        assertThrows(ApiException.class, () -> service.requireBookingAllowed("tenant-a", false));
    }
}
