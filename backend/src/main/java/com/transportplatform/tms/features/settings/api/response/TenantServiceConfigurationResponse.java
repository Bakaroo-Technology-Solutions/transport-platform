package com.transportplatform.tms.features.settings.api.response;

import com.transportplatform.tms.features.driver.domain.DriverDocumentType;
import com.transportplatform.tms.features.notification.domain.NotificationChannel;
import com.transportplatform.tms.features.organization.domain.ServiceType;
import com.transportplatform.tms.features.report.domain.ReportType;
import com.transportplatform.tms.features.ride.domain.RideBillingType;
import com.transportplatform.tms.features.ride.domain.RidePurpose;
import com.transportplatform.tms.features.settings.api.request.TenantServiceConfigurationRequest;
import com.transportplatform.tms.features.settings.domain.FundingSource;
import com.transportplatform.tms.features.settings.domain.RiderInformationField;
import com.transportplatform.tms.features.settings.domain.TenantApplicationModule;
import com.transportplatform.tms.features.settings.domain.TenantServiceProfile;
import java.time.Instant;
import java.util.List;
import java.util.Set;

public record TenantServiceConfigurationResponse(
        TenantServiceProfile serviceProfile,
        Set<TenantApplicationModule> enabledModules,
        Set<TenantApplicationModule> entitledModules,
        TenantServiceConfigurationRequest.BookingPolicy bookingPolicy,
        Set<ServiceType> serviceTypes,
        Set<FundingSource> fundingSources,
        Set<RiderInformationField> requiredRiderInformation,
        Set<RidePurpose> tripPurposes,
        Set<RideBillingType> billingModels,
        List<TenantServiceConfigurationRequest.OperatingHours> operatingHours,
        List<TenantServiceConfigurationRequest.HolidayEntry> holidays,
        Set<NotificationChannel> notificationChannels,
        Set<DriverDocumentType> driverComplianceRequirements,
        Set<ReportType> reportingPreferences,
        String updatedBy,
        Instant updatedAt) {
}
