package com.transportplatform.tms.features.riderguardianportal.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.billing.application.InvoiceFinancialService;
import com.transportplatform.tms.features.billing.application.InvoiceMapper;
import com.transportplatform.tms.features.billing.application.PaymentMapper;
import com.transportplatform.tms.features.billing.domain.InvoiceRepository;
import com.transportplatform.tms.features.billing.domain.PaymentRepository;
import com.transportplatform.tms.features.location.application.DriverLocationSnapshotMapper;
import com.transportplatform.tms.features.location.domain.DriverLocationSnapshotRepository;
import com.transportplatform.tms.features.notification.application.NotificationEventService;
import com.transportplatform.tms.features.notification.domain.NotificationRepository;
import com.transportplatform.tms.features.organization.domain.ServiceType;
import com.transportplatform.tms.features.portalaccess.domain.PortalSubjectType;
import com.transportplatform.tms.features.rider.domain.Rider;
import com.transportplatform.tms.features.rider.domain.RiderGuardianRepository;
import com.transportplatform.tms.features.riderguardianportal.api.request.RiderGuardianPortalRideCreateRequest;
import com.transportplatform.tms.features.ride.application.RideCodeGenerator;
import com.transportplatform.tms.features.ride.application.RideJourneyService;
import com.transportplatform.tms.features.ride.application.RideMapper;
import com.transportplatform.tms.features.ride.application.RideReferenceValidationService;
import com.transportplatform.tms.features.ride.application.RideScheduleValidator;
import com.transportplatform.tms.features.ride.domain.Ride;
import com.transportplatform.tms.features.ride.domain.RidePurpose;
import com.transportplatform.tms.features.ride.domain.RideRepository;
import com.transportplatform.tms.features.ride.domain.RideTripType;
import com.transportplatform.tms.features.rideevent.application.RideEventService;
import com.transportplatform.tms.features.settings.application.TenantTimeService;
import com.transportplatform.tms.features.settings.domain.FundingSource;
import com.transportplatform.tms.features.tenant.domain.Tenant;
import com.transportplatform.tms.features.tenant.domain.TenantRepository;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.util.ReflectionTestUtils;

class RiderGuardianPortalRoundTripTest {

    @Test
    void portalRoundTripCreatesLinkedOutboundAndReturnLegs() {
        var rides = mock(RideRepository.class);
        var access = mock(RiderGuardianPortalAccessService.class);
        var references = mock(RideReferenceValidationService.class);
        var codes = mock(RideCodeGenerator.class);
        var events = mock(RideEventService.class);
        var audit = mock(AuditLogService.class);
        var rider = new Rider();
        rider.setTenantId("tenant-a");
        rider.setFirstName("Taylor");
        rider.setLastName("Jordan");
        ReflectionTestUtils.setField(rider, "id", 7L);
        var user = new AuthenticatedUser(
                1L, "tenant-a", "rider@example.test", "Taylor", "Jordan", "",
                true, true, false, List.of(new SimpleGrantedAuthority("ROLE_RIDER")));
        when(access.resolveCurrentScope()).thenReturn(
                new RiderGuardianPortalAccessService.ResolvedRiderGuardianScope(
                        user, PortalSubjectType.RIDER, rider, null, List.of(), List.of(rider)));
        when(references.resolve("tenant-a", 7L, null, null, null, null)).thenReturn(
                new RideReferenceValidationService.ResolvedReferences(rider, null, null, null, null));
        when(codes.generate("tenant-a")).thenReturn("RIDE-1", "RIDE-2");
        when(rides.save(any(Ride.class))).thenAnswer(invocation -> {
            Ride saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 1L);
            return saved;
        });
        when(rides.saveAndFlush(any(Ride.class))).thenAnswer(invocation -> {
            Ride saved = invocation.getArgument(0);
            if (saved.getId() == null) ReflectionTestUtils.setField(saved, "id", 2L);
            return saved;
        });

        var service = new RiderGuardianPortalService(
                access,
                rides,
                mock(InvoiceRepository.class),
                mock(PaymentRepository.class),
                mock(NotificationRepository.class),
                mock(DriverLocationSnapshotRepository.class),
                mock(DriverLocationSnapshotMapper.class),
                mock(InvoiceMapper.class),
                mock(PaymentMapper.class),
                mock(InvoiceFinancialService.class),
                audit,
                references,
                new RideMapper(mock(RideScheduleValidator.class)),
                codes,
                events,
                mock(NotificationEventService.class),
                mock(RiderGuardianRepository.class),
                Clock.systemUTC(),
                mock(TenantTimeService.class));
        var tenants = mock(TenantRepository.class);
        when(tenants.lockForDispatch("tenant-a")).thenReturn(Optional.of(new Tenant()));
        ReflectionTestUtils.setField(service, "mutationTenants", tenants);
        ReflectionTestUtils.setField(
                service,
                "serviceConfiguration",
                mock(com.transportplatform.tms.features.settings.application.TenantServiceConfigurationService.class));
        ReflectionTestUtils.setField(service, "journeys", new RideJourneyService(rides, codes, events, audit));

        var response = service.createRide(roundTripRequest());

        assertEquals(1L, response.id());
        assertEquals(2L, response.linkedRideId());
        assertEquals("OUTBOUND", response.journeyLeg());
        ArgumentCaptor<Ride> saved = ArgumentCaptor.forClass(Ride.class);
        verify(rides, times(3)).saveAndFlush(saved.capture());
        Ride returnLeg = saved.getAllValues().get(1);
        assertEquals(RideTripType.ONE_WAY, returnLeg.getTripType());
        assertEquals(RidePurpose.MEDICAL_APPOINTMENT, returnLeg.getTripPurpose());
        assertEquals(FundingSource.MEDICAID, returnLeg.getFundingSource());
    }

    private RiderGuardianPortalRideCreateRequest roundTripRequest() {
        return new RiderGuardianPortalRideCreateRequest(
                null,
                null,
                ServiceType.NEMT,
                RideTripType.ROUND_TRIP,
                "1 Main St",
                null,
                "Town",
                "ST",
                "10000",
                "US",
                "2 Main St",
                null,
                "Town",
                "ST",
                "10001",
                "US",
                LocalDateTime.of(2026, 4, 1, 8, 0),
                LocalDateTime.of(2026, 4, 1, 9, 0),
                LocalDateTime.of(2026, 4, 1, 10, 0),
                LocalDateTime.of(2026, 4, 1, 11, 0),
                false,
                false,
                0,
                null,
                RidePurpose.MEDICAL_APPOINTMENT,
                FundingSource.MEDICAID);
    }
}
