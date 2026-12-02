package com.transportplatform.tms.features.ride.application;

import static org.junit.jupiter.api.Assertions.assertThrows;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.features.ride.domain.Ride;
import com.transportplatform.tms.features.ride.domain.RideTripType;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;

class RideBusinessRuleValidatorTest {

    @Test
    void roundTripReturnMustStartAfterOutboundDropoff() {
        Ride ride = new Ride();
        ride.setTripType(RideTripType.ROUND_TRIP);
        ride.setScheduledPickupAt(LocalDateTime.of(2026, 4, 1, 8, 0));
        ride.setScheduledDropoffAt(LocalDateTime.of(2026, 4, 1, 9, 0));
        ride.setReturnPickupAt(LocalDateTime.of(2026, 4, 1, 8, 30));
        ride.setReturnDropoffAt(LocalDateTime.of(2026, 4, 1, 9, 30));
        ride.setCompanionCount(0);

        assertThrows(ApiException.class, () -> RideBusinessRuleValidator.validate(ride));
    }
}
