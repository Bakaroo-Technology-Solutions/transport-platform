package com.transportplatform.tms.features.settings.application;

import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.audit.application.AuditLogCommand;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import com.transportplatform.tms.features.driver.domain.DriverDocumentType;
import com.transportplatform.tms.features.notification.domain.NotificationChannel;
import com.transportplatform.tms.features.organization.domain.ServiceType;
import com.transportplatform.tms.features.report.domain.ReportType;
import com.transportplatform.tms.features.ride.domain.RideBillingType;
import com.transportplatform.tms.features.ride.domain.RidePurpose;
import com.transportplatform.tms.features.saas.application.TenantFeatureResolutionService;
import com.transportplatform.tms.features.settings.api.request.TenantServiceConfigurationRequest;
import com.transportplatform.tms.features.settings.api.response.TenantServiceConfigurationResponse;
import com.transportplatform.tms.features.settings.domain.FundingSource;
import com.transportplatform.tms.features.settings.domain.RiderInformationField;
import com.transportplatform.tms.features.rider.domain.Rider;
import com.transportplatform.tms.features.settings.domain.TenantApplicationModule;
import com.transportplatform.tms.features.settings.domain.TenantServiceConfiguration;
import com.transportplatform.tms.features.settings.domain.TenantServiceConfigurationRepository;
import com.transportplatform.tms.features.settings.domain.TenantServiceProfile;
import com.transportplatform.tms.features.tenant.domain.Tenant;
import com.transportplatform.tms.features.tenant.domain.TenantRepository;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Collection;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TenantServiceConfigurationService {

    private static final TypeReference<TenantServiceConfigurationRequest> CONFIGURATION_TYPE =
            new TypeReference<>() {
            };
    private static final Set<NotificationChannel> SUPPORTED_NOTIFICATION_CHANNELS =
            Set.of(NotificationChannel.IN_APP, NotificationChannel.EMAIL);

    private final CurrentAuthenticatedUserService currentUserService;
    private final TenantRepository tenantRepository;
    private final TenantServiceConfigurationRepository configurationRepository;
    private final TenantFeatureResolutionService featureResolutionService;
    private final AuditLogService auditLogService;
    private final ObjectMapper objectMapper;

    public TenantServiceConfigurationService(
            CurrentAuthenticatedUserService currentUserService,
            TenantRepository tenantRepository,
            TenantServiceConfigurationRepository configurationRepository,
            TenantFeatureResolutionService featureResolutionService,
            AuditLogService auditLogService,
            ObjectMapper objectMapper) {
        this.currentUserService = currentUserService;
        this.tenantRepository = tenantRepository;
        this.configurationRepository = configurationRepository;
        this.featureResolutionService = featureResolutionService;
        this.auditLogService = auditLogService;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public TenantServiceConfigurationResponse getForCurrentTenant() {
        Tenant tenant = requireTenantAdmin(TransportPermission.COMPANY_SETTINGS_VIEW);
        return toResponse(tenant.getId(), load(tenant.getId()), null, null);
    }

    @Transactional
    public TenantServiceConfigurationResponse updateForCurrentTenant(
            TenantServiceConfigurationRequest request) {
        Tenant tenant = requireTenantAdmin(TransportPermission.COMPANY_SETTINGS_UPDATE);
        tenantRepository.lockForDispatch(tenant.getId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Tenant was not found."));
        validate(request, tenant.getId());

        TenantServiceConfiguration entity = configurationRepository.findById(tenant.getId())
                .orElseGet(TenantServiceConfiguration::new);
        TenantServiceConfigurationRequest previous = entity.getTenantId() == null
                ? defaults()
                : deserialize(entity.getConfigurationJson());
        Object oldSnapshot = snapshot(previous);
        entity.setTenantId(tenant.getId());
        entity.setConfigurationJson(serialize(request));
        TenantServiceConfiguration saved = configurationRepository.save(entity);

        auditLogService.record(new AuditLogCommand(
                null,
                tenant.getId(),
                "SETTINGS",
                "SERVICE_CONFIGURATION_UPDATED",
                "TENANT_SERVICE_CONFIGURATION",
                tenant.getId(),
                "Tenant service profile and operational policies were updated.",
                oldSnapshot,
                snapshot(request)));
        return toResponse(tenant.getId(), request, saved.getUpdatedBy(), saved.getUpdatedAt());
    }

    @Transactional(readOnly = true)
    public boolean isModuleEnabled(String tenantId, TenantApplicationModule module) {
        TenantServiceConfiguration entity = configurationRepository.findById(tenantId).orElse(null);
        if (entity == null) {
            return true;
        }
        return deserialize(entity.getConfigurationJson()).enabledModules().contains(module);
    }

    @Transactional(readOnly = true)
    public TenantServiceConfigurationRequest getConfiguration(String tenantId) {
        return load(tenantId);
    }

    @Transactional(readOnly = true)
    public boolean requiresTripApproval(String tenantId) {
        return load(tenantId).bookingPolicy().tripApprovalRequired();
    }

    @Transactional(readOnly = true)
    public boolean isReportEnabled(String tenantId, ReportType reportType) {
        TenantServiceConfiguration entity = configurationRepository.findById(tenantId).orElse(null);
        return entity == null || deserialize(entity.getConfigurationJson()).reportingPreferences().contains(reportType);
    }

    @Transactional(readOnly = true)
    public boolean isNotificationChannelEnabled(String tenantId, NotificationChannel channel) {
        TenantServiceConfiguration entity = configurationRepository.findById(tenantId).orElse(null);
        return entity == null || deserialize(entity.getConfigurationJson()).notificationChannels().contains(channel);
    }

    @Transactional(readOnly = true)
    public Set<DriverDocumentType> requiredDriverDocuments(String tenantId) {
        return load(tenantId).driverComplianceRequirements();
    }

    public void validateRiderInformation(
            String tenantId,
            com.transportplatform.tms.features.rider.api.request.RiderUpsertRequest request) {
        validateRiderInformation(
                tenantId,
                request.dateOfBirth(),
                request.email(),
                request.homeAddressLine1(),
                request.emergencyContactName(),
                request.emergencyContactPhone(),
                request.mobilityNeeds(),
                request.organizationId());
    }

    public void validateRiderInformation(String tenantId, Rider rider) {
        validateRiderInformation(
                tenantId,
                rider.getDateOfBirth(),
                rider.getEmail(),
                rider.getHomeAddressLine1(),
                rider.getEmergencyContactName(),
                rider.getEmergencyContactPhone(),
                rider.getMobilityNeeds(),
                rider.getOrganizationId());
    }

    private void validateRiderInformation(
            String tenantId,
            LocalDate dateOfBirth,
            String email,
            String homeAddress,
            String emergencyContactName,
            String emergencyContactPhone,
            Set<?> mobilityNeeds,
            Long organizationId) {
        Set<RiderInformationField> required = load(tenantId).requiredRiderInformation();
        if (required.contains(RiderInformationField.DATE_OF_BIRTH) && dateOfBirth == null) {
            throw validation("Date of birth is required by this tenant's rider profile.");
        }
        if (required.contains(RiderInformationField.EMAIL) && isBlank(email)) {
            throw validation("Email is required by this tenant's rider profile.");
        }
        if (required.contains(RiderInformationField.HOME_ADDRESS) && isBlank(homeAddress)) {
            throw validation("A home address is required by this tenant's rider profile.");
        }
        if (required.contains(RiderInformationField.EMERGENCY_CONTACT)
                && (isBlank(emergencyContactName) || isBlank(emergencyContactPhone))) {
            throw validation("Emergency contact name and phone are required by this tenant's rider profile.");
        }
        if (required.contains(RiderInformationField.MOBILITY_NEEDS)
                && (mobilityNeeds == null || mobilityNeeds.isEmpty())) {
            throw validation("At least one mobility need is required by this tenant's rider profile.");
        }
        if (required.contains(RiderInformationField.ORGANIZATION) && organizationId == null) {
            throw validation("An organization is required by this tenant's rider profile.");
        }
    }

    public void requireBookingAllowed(String tenantId, boolean guardian) {
        TenantServiceConfigurationRequest.BookingPolicy booking = load(tenantId).bookingPolicy();
        if (guardian ? !booking.guardianBooking() : !booking.riderSelfServiceBooking()) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    guardian ? "Guardian booking is disabled for this workspace."
                            : "Rider self-service booking is disabled for this workspace.");
        }
    }

    public void validateSchedule(String tenantId, LocalDateTimePair times) {
        TenantServiceConfigurationRequest configuration = load(tenantId);
        if (configuration.operatingHours().isEmpty() && configuration.holidays().isEmpty()) {
            return;
        }
        Set<LocalDate> holidays = configuration.holidays().stream()
                .map(TenantServiceConfigurationRequest.HolidayEntry::date)
                .collect(java.util.stream.Collectors.toSet());
        Map<DayOfWeek, TenantServiceConfigurationRequest.OperatingHours> hoursByDay =
                new LinkedHashMap<>();
        configuration.operatingHours().forEach(hours -> hoursByDay.put(hours.dayOfWeek(), hours));
        for (var time : times.values()) {
            if (time == null) {
                continue;
            }
            if (holidays.contains(time.toLocalDate())) {
                throw validation("Trips cannot be scheduled on a tenant holiday.");
            }
            if (!configuration.operatingHours().isEmpty()) {
                var dailyHours = hoursByDay.get(time.getDayOfWeek());
                if (dailyHours == null || time.toLocalTime().isBefore(dailyHours.opensAt())
                        || time.toLocalTime().isAfter(dailyHours.closesAt())) {
                    throw validation("The scheduled trip time is outside this tenant's operating hours.");
                }
            }
        }
    }

    public void validateRidePolicy(
            String tenantId,
            ServiceType serviceType,
            RidePurpose tripPurpose,
            FundingSource fundingSource,
            RideBillingType billingType,
            boolean creating,
            boolean dispatcherCreated) {
        TenantServiceConfigurationRequest configuration = load(tenantId);
        if (!configuration.serviceTypes().contains(serviceType)) {
            throw validation("This service type is not enabled for the tenant.");
        }
        if (!configuration.tripPurposes().isEmpty()
                && (tripPurpose == null || !configuration.tripPurposes().contains(tripPurpose))) {
            throw validation("Select a trip purpose enabled for this tenant.");
        }
        if (!configuration.fundingSources().isEmpty()
                && (fundingSource == null || !configuration.fundingSources().contains(fundingSource))) {
            throw validation("Select a funding source enabled for this tenant.");
        }
        if (billingType != null && !configuration.billingModels().contains(billingType)) {
            throw validation("This billing model is not enabled for the tenant.");
        }
        if (creating && dispatcherCreated && !configuration.bookingPolicy().dispatcherCreatedBooking()) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "Dispatcher-created bookings are disabled for this workspace.");
        }
    }

    public void validateMedicaidEligibility(
            String tenantId,
            ServiceType serviceType,
            com.transportplatform.tms.features.rider.domain.Rider rider,
            java.time.LocalDate tripDate) {
        if (serviceType != ServiceType.NEMT
                || !load(tenantId).bookingPolicy().medicaidEligibilityRequired()) {
            return;
        }
        if (!rider.isMedicaidEligibilityVerified()
                || rider.getMedicaidEligibilityThrough() == null
                || rider.getMedicaidEligibilityThrough().isBefore(tripDate)) {
            throw validation("Current Medicaid eligibility verification is required for this NEMT trip.");
        }
    }

    private TenantServiceConfigurationRequest load(String tenantId) {
        return configurationRepository.findById(tenantId)
                .map(entity -> deserialize(entity.getConfigurationJson()))
                .orElseGet(TenantServiceConfigurationService::defaults);
    }

    private TenantServiceConfigurationResponse toResponse(
            String tenantId,
            TenantServiceConfigurationRequest configuration,
            String updatedBy,
            java.time.Instant updatedAt) {
        Set<TenantApplicationModule> entitled = EnumSet.allOf(TenantApplicationModule.class);
        Map<String, Boolean> resolved = new LinkedHashMap<>();
        featureResolutionService.resolveForTenant(tenantId).forEach(flag -> {
            resolved.put(flag.moduleKey(), flag.enabled());
            resolved.put(flag.flagCode(), flag.enabled());
        });
        entitled.removeIf(module -> !resolved.getOrDefault(module.name(), true));
        Set<TenantApplicationModule> enabled = EnumSet.noneOf(TenantApplicationModule.class);
        enabled.addAll(configuration.enabledModules());
        enabled.retainAll(entitled);
        TenantServiceConfiguration entity = configurationRepository.findById(tenantId).orElse(null);
        return new TenantServiceConfigurationResponse(
                configuration.serviceProfile(),
                Set.copyOf(enabled),
                Set.copyOf(entitled),
                configuration.bookingPolicy(),
                Set.copyOf(configuration.serviceTypes()),
                Set.copyOf(configuration.fundingSources()),
                Set.copyOf(configuration.requiredRiderInformation()),
                Set.copyOf(configuration.tripPurposes()),
                Set.copyOf(configuration.billingModels()),
                List.copyOf(configuration.operatingHours()),
                List.copyOf(configuration.holidays()),
                Set.copyOf(configuration.notificationChannels()),
                Set.copyOf(configuration.driverComplianceRequirements()),
                Set.copyOf(configuration.reportingPreferences()),
                updatedBy != null ? updatedBy : entity == null ? null : entity.getUpdatedBy(),
                updatedAt != null ? updatedAt : entity == null ? null : entity.getUpdatedAt());
    }

    private Tenant requireTenantAdmin(TransportPermission permission) {
        AuthenticatedUser user = currentUserService.requireCurrentUser();
        boolean authorized = user.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("PERMISSION_" + permission.name()));
        if (!authorized || user.tenantId() == null || user.tenantId().isBlank()) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "Company settings permission is required for service profile settings.");
        }
        return tenantRepository.findById(user.tenantId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Tenant was not found."));
    }

    private void validate(TenantServiceConfigurationRequest request, String tenantId) {
        if (request == null || request.serviceProfile() == null || request.bookingPolicy() == null
                || request.enabledModules() == null || request.serviceTypes() == null
                || request.fundingSources() == null || request.requiredRiderInformation() == null
                || request.tripPurposes() == null || request.billingModels() == null
                || request.operatingHours() == null || request.holidays() == null
                || request.notificationChannels() == null || request.driverComplianceRequirements() == null
                || request.reportingPreferences() == null) {
            throw validation("All tenant service configuration sections are required.");
        }
        if (containsNull(request.enabledModules()) || request.serviceTypes().isEmpty()
                || containsNull(request.serviceTypes()) || containsNull(request.fundingSources())
                || containsNull(request.requiredRiderInformation()) || containsNull(request.tripPurposes())
                || containsNull(request.billingModels()) || containsNull(request.notificationChannels())
                || containsNull(request.driverComplianceRequirements())
                || containsNull(request.reportingPreferences())
                || containsNull(request.operatingHours()) || containsNull(request.holidays())) {
            throw validation("Select at least one supported service type and valid application modules.");
        }
        if (!SUPPORTED_NOTIFICATION_CHANNELS.containsAll(request.notificationChannels())) {
            throw validation("Only in-app and email notification channels are currently supported.");
        }
        Map<String, Boolean> entitlements = new LinkedHashMap<>();
        featureResolutionService.resolveForTenant(tenantId).forEach(flag -> {
            entitlements.put(flag.moduleKey(), flag.enabled());
            entitlements.put(flag.flagCode(), flag.enabled());
        });
        for (TenantApplicationModule module : request.enabledModules()) {
            if (!entitlements.getOrDefault(module.name(), true)) {
                throw validation("The subscription does not entitle this workspace to the " + module.name() + " module.");
            }
        }
        if ((request.bookingPolicy().riderSelfServiceBooking() || request.bookingPolicy().guardianBooking())
                && !request.enabledModules().contains(TenantApplicationModule.PORTAL_RIDER_GUARDIAN)) {
            throw validation("Enable the rider and guardian portal module before enabling portal booking.");
        }
        if (request.bookingPolicy().medicaidEligibilityRequired()
                && !request.fundingSources().contains(FundingSource.MEDICAID)) {
            throw validation("Medicaid eligibility can only be required when Medicaid is an enabled funding source.");
        }
        if (request.operatingHours().size() > DayOfWeek.values().length
                || request.operatingHours().stream().map(TenantServiceConfigurationRequest.OperatingHours::dayOfWeek)
                        .distinct().count() != request.operatingHours().size()) {
            throw validation("Operating hours must contain no more than one entry per day.");
        }
        if (request.operatingHours().stream().anyMatch(hours -> hours.dayOfWeek() == null
                || hours.opensAt() == null || hours.closesAt() == null
                || !hours.opensAt().isBefore(hours.closesAt()))) {
            throw validation("Each operating-hours entry must open before it closes on the same day.");
        }
        if (request.holidays().size() > 500
                || request.holidays().stream().map(TenantServiceConfigurationRequest.HolidayEntry::date)
                        .distinct().count() != request.holidays().size()
                || request.holidays().stream().anyMatch(holiday -> holiday.date() == null
                        || isBlank(holiday.name()) || holiday.name().length() > 100)) {
            throw validation("Holiday dates must be unique and each holiday must have a name of 100 characters or fewer.");
        }
    }

    private static TenantServiceConfigurationRequest defaults() {
        return new TenantServiceConfigurationRequest(
                TenantServiceProfile.GENERAL_TRANSPORTATION,
                EnumSet.allOf(TenantApplicationModule.class),
                new TenantServiceConfigurationRequest.BookingPolicy(false, false, true, false, false),
                EnumSet.allOf(ServiceType.class),
                EnumSet.noneOf(FundingSource.class),
                EnumSet.noneOf(RiderInformationField.class),
                EnumSet.noneOf(RidePurpose.class),
                EnumSet.allOf(RideBillingType.class),
                List.of(),
                List.of(),
                EnumSet.of(NotificationChannel.IN_APP, NotificationChannel.EMAIL),
                EnumSet.of(DriverDocumentType.DRIVER_LICENSE, DriverDocumentType.BACKGROUND_CHECK,
                        DriverDocumentType.DRUG_TEST, DriverDocumentType.CONTRACT_AGREEMENT),
                EnumSet.allOf(ReportType.class));
    }

    private String serialize(TenantServiceConfigurationRequest configuration) {
        try {
            return objectMapper.writeValueAsString(configuration);
        } catch (JacksonException exception) {
            throw new IllegalStateException("Tenant service configuration could not be serialized.", exception);
        }
    }

    private TenantServiceConfigurationRequest deserialize(String configurationJson) {
        try {
            return objectMapper.readValue(configurationJson, CONFIGURATION_TYPE);
        } catch (JacksonException exception) {
            throw new IllegalStateException("Stored tenant service configuration is invalid.", exception);
        }
    }

    private Object snapshot(TenantServiceConfigurationRequest configuration) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("serviceProfile", configuration.serviceProfile());
        values.put("enabledModules", configuration.enabledModules());
        values.put("bookingPolicy", configuration.bookingPolicy());
        values.put("serviceTypes", configuration.serviceTypes());
        values.put("fundingSources", configuration.fundingSources());
        values.put("requiredRiderInformation", configuration.requiredRiderInformation());
        values.put("tripPurposes", configuration.tripPurposes());
        values.put("billingModels", configuration.billingModels());
        values.put("operatingHours", configuration.operatingHours());
        values.put("holidays", configuration.holidays().stream().map(holiday -> Map.of(
                "date", holiday.date(), "name", holiday.name())).toList());
        values.put("notificationChannels", configuration.notificationChannels());
        values.put("driverComplianceRequirements", configuration.driverComplianceRequirements());
        values.put("reportingPreferences", configuration.reportingPreferences());
        return values;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static boolean containsNull(Collection<?> values) {
        return values.stream().anyMatch(java.util.Objects::isNull);
    }

    private static ApiException validation(String message) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, message);
    }

    public record LocalDateTimePair(java.time.LocalDateTime... values) {
    }
}
