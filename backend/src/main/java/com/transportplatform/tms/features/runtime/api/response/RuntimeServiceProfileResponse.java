package com.transportplatform.tms.features.runtime.api.response;

import com.transportplatform.tms.features.organization.domain.ServiceType;
import com.transportplatform.tms.features.ride.domain.RideBillingType;
import com.transportplatform.tms.features.ride.domain.RidePurpose;
import com.transportplatform.tms.features.settings.api.request.TenantServiceConfigurationRequest;
import com.transportplatform.tms.features.settings.domain.FundingSource;
import com.transportplatform.tms.features.settings.domain.RiderInformationField;
import com.transportplatform.tms.features.settings.domain.TenantServiceProfile;
import java.util.Set;

public record RuntimeServiceProfileResponse(
        TenantServiceProfile serviceProfile,
        TenantServiceConfigurationRequest.BookingPolicy bookingPolicy,
        Set<ServiceType> serviceTypes,
        Set<FundingSource> fundingSources,
        Set<RiderInformationField> requiredRiderInformation,
        Set<RidePurpose> tripPurposes,
        Set<RideBillingType> billingModels) {
}
