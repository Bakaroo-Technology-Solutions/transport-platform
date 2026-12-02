package com.transportplatform.tms.features.ride.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.times;

import com.transportplatform.tms.features.organization.domain.ServiceType;
import com.transportplatform.tms.features.rider.domain.Rider;
import com.transportplatform.tms.features.ride.api.request.RideUpsertRequest;
import com.transportplatform.tms.features.ride.domain.Ride;
import com.transportplatform.tms.features.ride.domain.RideTripType;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class RideMapperMedicaidEligibilityTest {

    @Test
    void companyRoundTripValidatesMedicaidEligibilityForBothPickupDates() {
        assertBothLegDatesValidated(false);
    }

    @Test
    void portalRoundTripValidatesMedicaidEligibilityForBothPickupDates() {
        assertBothLegDatesValidated(true);
    }

    private void assertBothLegDatesValidated(boolean portal) {
        var schedule = mock(RideScheduleValidator.class);
        doNothing().when(schedule).validate(
                anyString(), any(RideUpsertRequest.class), anyBoolean(), anyBoolean());
        var mapper = new RideMapper(schedule);
        var rider = new Rider();
        var references = new RideReferenceValidationService.ResolvedReferences(
                rider, null, null, null, null);
        var ride = new Ride();
        ride.setTenantId("tenant-a");
        var request = roundTripRequest();

        if (portal) {
            mapper.applyPortal(ride, request, references);
        } else {
            mapper.apply(ride, request, references);
        }

        ArgumentCaptor<LocalDate> dates = ArgumentCaptor.forClass(LocalDate.class);
        verify(schedule, times(2)).validateMedicaidEligibility(
                org.mockito.ArgumentMatchers.eq("tenant-a"),
                org.mockito.ArgumentMatchers.eq(ServiceType.NEMT),
                org.mockito.ArgumentMatchers.same(rider),
                dates.capture());
        assertEquals(
                List.of(LocalDate.of(2026, 4, 1), LocalDate.of(2026, 4, 2)),
                dates.getAllValues());
    }

    private RideUpsertRequest roundTripRequest() {
        return new RideUpsertRequest(
                1L, null, null, null, null, ServiceType.NEMT, RideTripType.ROUND_TRIP,
                "1 Main St", null, "Town", "ST", "10000", "US",
                "2 Main St", null, "Town", "ST", "10001", "US",
                LocalDateTime.of(2026, 4, 1, 8, 0), LocalDateTime.of(2026, 4, 1, 9, 0),
                LocalDateTime.of(2026, 4, 2, 8, 0), LocalDateTime.of(2026, 4, 2, 9, 0),
                false, false, 0, null, null, null, null, null, null, null, null);
    }
}
