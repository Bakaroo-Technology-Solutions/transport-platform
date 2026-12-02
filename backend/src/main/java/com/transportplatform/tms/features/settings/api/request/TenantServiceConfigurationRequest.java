package com.transportplatform.tms.features.settings.api.request;

import com.transportplatform.tms.features.driver.domain.DriverDocumentType;
import com.transportplatform.tms.features.notification.domain.NotificationChannel;
import com.transportplatform.tms.features.report.domain.ReportType;
import com.transportplatform.tms.features.ride.domain.RideBillingType;
import com.transportplatform.tms.features.ride.domain.RidePurpose;
import com.transportplatform.tms.features.settings.domain.FundingSource;
import com.transportplatform.tms.features.settings.domain.RiderInformationField;
import com.transportplatform.tms.features.settings.domain.TenantApplicationModule;
import com.transportplatform.tms.features.settings.domain.TenantServiceProfile;
import com.transportplatform.tms.features.organization.domain.ServiceType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Set;

public record TenantServiceConfigurationRequest(
        @NotNull TenantServiceProfile serviceProfile,
        @NotNull Set<TenantApplicationModule> enabledModules,
        @NotNull @Valid BookingPolicy bookingPolicy,
        @NotNull Set<ServiceType> serviceTypes,
        @NotNull Set<FundingSource> fundingSources,
        @NotNull Set<RiderInformationField> requiredRiderInformation,
        @NotNull Set<RidePurpose> tripPurposes,
        @NotNull Set<RideBillingType> billingModels,
        @NotNull @Valid List<OperatingHours> operatingHours,
        @NotNull @Valid List<HolidayEntry> holidays,
        @NotNull Set<NotificationChannel> notificationChannels,
        @NotNull Set<DriverDocumentType> driverComplianceRequirements,
        @NotNull Set<ReportType> reportingPreferences) {

    public record BookingPolicy(
            boolean riderSelfServiceBooking,
            boolean guardianBooking,
            boolean dispatcherCreatedBooking,
            boolean tripApprovalRequired,
            boolean medicaidEligibilityRequired) {
    }

    public record OperatingHours(
            @NotNull DayOfWeek dayOfWeek,
            @NotNull LocalTime opensAt,
            @NotNull LocalTime closesAt) {
    }

    public record HolidayEntry(
            @NotNull LocalDate date,
            @NotNull String name) {
    }
}
