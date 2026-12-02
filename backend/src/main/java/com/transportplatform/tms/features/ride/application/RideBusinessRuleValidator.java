package com.transportplatform.tms.features.ride.application;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.features.ride.domain.Ride;
import com.transportplatform.tms.features.ride.domain.RideTripType;
import org.springframework.http.HttpStatus;

public final class RideBusinessRuleValidator {

    private RideBusinessRuleValidator() {}

    public static void validate(Ride ride) {
        if (ride.getScheduledDropoffAt() != null
                && ride.getScheduledDropoffAt().isBefore(ride.getScheduledPickupAt())) {
            throw validationFailure("Scheduled dropoff time cannot be earlier than scheduled pickup time.");
        }
        if (ride.getTripType() == RideTripType.ONE_WAY) {
            if (ride.getReturnPickupAt() != null || ride.getReturnDropoffAt() != null) {
                throw validationFailure("Return trip times can only be provided for round-trip rides.");
            }
        } else {
            if (ride.getReturnPickupAt() == null || ride.getReturnDropoffAt() == null) {
                throw validationFailure("Return pickup and return dropoff times are required for round-trip rides.");
            }
            if (ride.getScheduledDropoffAt() != null
                    && ride.getReturnPickupAt().isBefore(ride.getScheduledDropoffAt())) {
                throw validationFailure("Return pickup time cannot be earlier than scheduled dropoff time.");
            }
            if (ride.getReturnDropoffAt().isBefore(ride.getReturnPickupAt())) {
                throw validationFailure("Return dropoff time cannot be earlier than return pickup time.");
            }
        }
        if (ride.getCompanionCount() < 0) {
            throw validationFailure("Companion count cannot be negative.");
        }
    }

    private static ApiException validationFailure(String message) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, message);
    }
}
