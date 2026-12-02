package com.transportplatform.tms.features.ride.application;
import com.transportplatform.tms.features.settings.domain.TenantSettingsRepository;
import com.transportplatform.tms.features.ride.api.request.RideUpsertRequest;
import com.transportplatform.tms.features.settings.application.TenantServiceConfigurationService;
import com.transportplatform.tms.common.exception.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import java.time.*;
@Component
public class RideScheduleValidator {
    private final TenantSettingsRepository settings;
    private final TenantServiceConfigurationService serviceConfiguration;
    public RideScheduleValidator(
            TenantSettingsRepository settings,
            TenantServiceConfigurationService serviceConfiguration) {
        this.settings=settings;
        this.serviceConfiguration=serviceConfiguration;
    }
    public void validate(String tenantId,RideUpsertRequest request) { validate(tenantId, request, true, true); }
    public void validate(String tenantId,RideUpsertRequest request, boolean creating) {
        validate(tenantId, request, creating, true);
    }
    public void validate(String tenantId,RideUpsertRequest request, boolean creating, boolean dispatcherCreated) {
        var policy = settings.findById(tenantId).orElseGet(() -> com.transportplatform.tms.features.settings.application.CompanySettingsService.defaultSettings(tenantId));
        if (creating && dispatcherCreated && !policy.isAllowManualRideCreation()) throw new ApiException(ErrorCode.FORBIDDEN,HttpStatus.FORBIDDEN,"Manual ride creation is disabled for this company.");
        if (request.tripType() == com.transportplatform.tms.features.ride.domain.RideTripType.ROUND_TRIP && !policy.isAllowRoundTripRides())
            throw new ApiException(ErrorCode.FORBIDDEN,HttpStatus.FORBIDDEN,"Round trips are disabled for this company.");
        ZoneId zone=ZoneId.of(settings.findById(tenantId).map(s->s.getTimezone()).orElse("UTC"));
        for(LocalDateTime time: new LocalDateTime[]{request.scheduledPickupAt(),request.scheduledDropoffAt(),request.returnPickupAt(),request.returnDropoffAt()}) {
            if(time!=null && zone.getRules().getValidOffsets(time).size()!=1) throw new ApiException(ErrorCode.VALIDATION_FAILED,HttpStatus.BAD_REQUEST,
                "This local time is ambiguous or unavailable during a daylight-saving change in "+zone+". Choose another time.");
        }
        if(request.returnPickupAt()!=null && request.scheduledPickupAt()!=null && !request.returnPickupAt().isAfter(request.scheduledPickupAt()))
            throw new ApiException(ErrorCode.VALIDATION_FAILED,HttpStatus.BAD_REQUEST,"Return pickup must be after outbound pickup.");
        serviceConfiguration.validateRidePolicy(
                tenantId,
                request.serviceType(),
                request.tripPurpose(),
                request.fundingSource(),
                request.billingType(),
                creating,
                dispatcherCreated);
        serviceConfiguration.validateSchedule(tenantId, new TenantServiceConfigurationService.LocalDateTimePair(
                request.scheduledPickupAt(),
                request.scheduledDropoffAt(),
                request.returnPickupAt(),
                request.returnDropoffAt()));
        if (creating && serviceConfiguration.requiresTripApproval(tenantId)
                && request.status() == com.transportplatform.tms.features.ride.domain.RideStatus.SCHEDULED) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "This tenant requires a trip review before a ride can be scheduled.");
        }
    }

    public void validateMedicaidEligibility(
            String tenantId,
            com.transportplatform.tms.features.organization.domain.ServiceType serviceType,
            com.transportplatform.tms.features.rider.domain.Rider rider,
            LocalDate tripDate) {
        serviceConfiguration.validateMedicaidEligibility(tenantId, serviceType, rider, tripDate);
    }
}
