package com.transportplatform.tms.features.settings.application;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.audit.application.AuditLogCommand;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import com.transportplatform.tms.features.settings.api.request.CompanySettingsUpdateRequest;
import com.transportplatform.tms.features.settings.api.response.CompanySettingsResponse;
import com.transportplatform.tms.features.settings.domain.TenantSettings;
import com.transportplatform.tms.features.settings.domain.TenantSettingsRepository;
import com.transportplatform.tms.features.tenant.domain.Tenant;
import com.transportplatform.tms.features.tenant.domain.TenantRepository;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CompanySettingsService {
    @org.springframework.beans.factory.annotation.Autowired private org.springframework.jdbc.core.JdbcTemplate timeDb;
    @org.springframework.beans.factory.annotation.Autowired private com.transportplatform.tms.common.concurrency.WorkflowLockService financialLocks;

    private final CurrentAuthenticatedUserService currentAuthenticatedUserService;
    private final TenantRepository tenantRepository;
    private final TenantSettingsRepository tenantSettingsRepository;
    private final AuditLogService auditLogService;

    public CompanySettingsService(CurrentAuthenticatedUserService currentAuthenticatedUserService,
            TenantRepository tenantRepository,
            TenantSettingsRepository tenantSettingsRepository,
            AuditLogService auditLogService) {
        this.currentAuthenticatedUserService = currentAuthenticatedUserService;
        this.tenantRepository = tenantRepository;
        this.tenantSettingsRepository = tenantSettingsRepository;
        this.auditLogService = auditLogService;
    }

    @Transactional(readOnly = true)
    public CompanySettingsResponse getCompanySettings() {
        Tenant tenant = requireCompanyTenant(TransportPermission.COMPANY_SETTINGS_VIEW);
        TenantSettings settings = getOrCreateDefaults(tenant.getId());
        return toResponse(tenant, settings);
    }

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public CompanySettingsResponse updateCompanySettings(CompanySettingsUpdateRequest request) {
        Tenant tenant = requireCompanyTenant(TransportPermission.COMPANY_SETTINGS_UPDATE);
        tenantRepository.lockForDispatch(tenant.getId()).orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Tenant was not found."));
        financialLocks.lock(tenant.getId(), "FINANCE", 0);
        TenantSettings settings = getOrCreateDefaults(tenant.getId());
        if (!java.util.Objects.equals(trimToNull(request.primaryColor()), settings.getPrimaryColor())
                || !java.util.Objects.equals(trimToNull(request.secondaryColor()), settings.getSecondaryColor())
                || !java.util.Objects.equals(trimToNull(request.accentColor()), settings.getAccentColor())) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Choose a predefined theme in the tenant appearance section. Refresh settings before saving other changes.");
        }
        Object oldSnapshot = snapshot(tenant, settings);

        tenant.setCompanyName(request.companyName().trim());
        tenant.setLegalName(request.legalName().trim());
        tenant.setBusinessType(request.businessType().trim());
        tenant.setEmail(request.supportEmail().trim().toLowerCase());
        tenant.setPhone(request.supportPhone().trim());
        tenant.setAddressLine1(request.addressLine1().trim());
        tenant.setAddressLine2(trimToNull(request.addressLine2()));
        tenant.setCity(request.city().trim());
        tenant.setState(request.state().trim());
        tenant.setZipCode(request.zipCode().trim());
        tenant.setCountry(request.country().trim());

        settings.setTenantId(tenant.getId());
        try { if (!java.time.ZoneId.getAvailableZoneIds().contains(request.timezone().trim())) throw new java.time.DateTimeException("Use an IANA timezone"); java.time.ZoneId.of(request.timezone().trim()); }
        catch (java.time.DateTimeException ex) { throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Choose a valid IANA timezone."); }
        if (!java.util.Objects.equals(settings.getTimezone(), request.timezone().trim())
                && timeDb.queryForObject("SELECT (SELECT COUNT(*) FROM rides WHERE tenant_id=?) + (SELECT COUNT(*) FROM routes WHERE tenant_id=?) + (SELECT COUNT(*) FROM recurring_ride_schedules WHERE tenant_id=?)", Long.class,
                        tenant.getId(), tenant.getId(), tenant.getId()) > 0)
            throw new ApiException(ErrorCode.RESOURCE_CONFLICT, HttpStatus.CONFLICT,
                    "The service timezone cannot change after trips, routes or recurring schedules exist. Contact support for a planned schedule migration.");
        settings.setTimezone(request.timezone().trim());
        if (!"USD".equals(request.currency())) throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Only USD is supported.");
        settings.setCurrency("USD");
        settings.setDateFormat(request.dateFormat().trim());
        settings.setDefaultRideLeadTimeMinutes(request.defaultRideLeadTimeMinutes());
        settings.setAllowManualRideCreation(request.allowManualRideCreation());
        settings.setAllowRoundTripRides(request.allowRoundTripRides());
        settings.setDispatchStrictComplianceMode(true);
        settings.setDefaultInvoiceDueDays(request.defaultInvoiceDueDays());
        settings.setDefaultNotificationPreferencesSummary(trimToNull(request.defaultNotificationPreferencesSummary()));
        settings.setRequireDriverLicense(true);
        settings.setRequireBackgroundCheck(true);
        settings.setRequireDrugTest(true);
        settings.setRequireVehicleRegistration(true);
        settings.setRequireVehicleInsurance(true);
        settings.setRequireVehicleInspection(true);
        settings.setExpiringSoonThresholdDays(request.expiringSoonThresholdDays());
        settings.setInvoicePrefix(request.invoicePrefix().trim().toUpperCase());
        settings.setPaymentPrefix(request.paymentPrefix().trim().toUpperCase());
        settings.setPricingRulePrefix(request.pricingRulePrefix().trim().toUpperCase());
        settings.setTaxEnabled(request.taxEnabled());
        settings.setDefaultTaxRate(request.defaultTaxRate().setScale(2, java.math.RoundingMode.HALF_UP));
        settings.setAllowManualInvoiceOverrides(request.allowManualInvoiceOverrides());
        settings.setDisplayName(trimToNull(request.displayName()));
        settings.setCompanyLogoUrl(trimToNull(request.companyLogoUrl()));
        settings.setFaviconUrl(trimToNull(request.faviconUrl()));
        settings.setWebsite(trimToNull(request.website()));
        settings.setCustomLoginWelcomeText(trimToNull(request.customLoginWelcomeText()));
        settings.setCustomFooterText(trimToNull(request.customFooterText()));
        settings.setPrimaryColor(trimToNull(request.primaryColor()));
        settings.setSecondaryColor(trimToNull(request.secondaryColor()));
        settings.setAccentColor(trimToNull(request.accentColor()));

        tenantRepository.save(tenant);
        TenantSettings savedSettings = tenantSettingsRepository.save(settings);
        auditLogService.record(new AuditLogCommand(
                null,
                tenant.getId(),
                "SETTINGS",
                "UPDATED",
                "TENANT_SETTINGS",
                tenant.getId(),
                "Company settings were updated.",
                oldSnapshot,
                snapshot(tenant, savedSettings)));
        return toResponse(tenant, savedSettings);
    }

    @Transactional(readOnly = true)
    public int calculateProfileCompleteness(String tenantId) {
        Tenant tenant = tenantRepository.findById(tenantId)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Tenant was not found."));
        TenantSettings settings = getOrCreateDefaults(tenantId);
        return calculateProfileCompleteness(tenant, settings);
    }

    private Tenant requireCompanyTenant(TransportPermission permission) {
        AuthenticatedUser user = currentAuthenticatedUserService.requireCurrentUser();
        boolean authorized = user.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("PERMISSION_" + permission.name()));
        if (!authorized || user.tenantId() == null || user.tenantId().isBlank()) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "Company settings permission is required.");
        }
        return tenantRepository.findById(user.tenantId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Tenant was not found."));
    }

    private TenantSettings getOrCreateDefaults(String tenantId) {
        return tenantSettingsRepository.findById(tenantId).orElseGet(() -> defaultSettings(tenantId));
    }

    public static TenantSettings defaultSettings(String tenantId) {
        TenantSettings settings = new TenantSettings();
        settings.setTenantId(tenantId);
        settings.setTimezone("UTC");
        settings.setCurrency("USD");
        settings.setDateFormat("MM/dd/yyyy");
        settings.setDefaultRideLeadTimeMinutes(120);
        settings.setAllowManualRideCreation(true);
        settings.setAllowRoundTripRides(true);
        settings.setDispatchStrictComplianceMode(true);
        settings.setDefaultInvoiceDueDays(30);
        settings.setDefaultNotificationPreferencesSummary("In-app notifications enabled for operational alerts.");
        settings.setRequireDriverLicense(true);
        settings.setRequireBackgroundCheck(true);
        settings.setRequireDrugTest(true);
        settings.setRequireVehicleRegistration(true);
        settings.setRequireVehicleInsurance(true);
        settings.setRequireVehicleInspection(true);
        settings.setExpiringSoonThresholdDays(30);
        settings.setInvoicePrefix("INV");
        settings.setPaymentPrefix("PAY");
        settings.setPricingRulePrefix("PRICE");
        settings.setTaxEnabled(false);
        settings.setDefaultTaxRate(BigDecimal.ZERO.setScale(2));
        settings.setAllowManualInvoiceOverrides(false);
        settings.setDisplayName(null);
        settings.setCompanyLogoUrl(null);
        settings.setFaviconUrl(null);
        settings.setWebsite(null);
        settings.setCustomLoginWelcomeText(null);
        settings.setCustomFooterText(null);
        settings.setPrimaryColor(null);
        settings.setSecondaryColor(null);
        settings.setAccentColor(null);
        return settings;
    }

    private CompanySettingsResponse toResponse(Tenant tenant, TenantSettings settings) {
        return new CompanySettingsResponse(
                tenant.getId(),
                tenant.getCompanyName(),
                tenant.getLegalName(),
                tenant.getBusinessType(),
                tenant.getEmail(),
                tenant.getPhone(),
                tenant.getAddressLine1(),
                tenant.getAddressLine2(),
                tenant.getCity(),
                tenant.getState(),
                tenant.getZipCode(),
                tenant.getCountry(),
                settings.getTimezone(),
                settings.getCurrency(),
                settings.getDateFormat(),
                settings.getDefaultRideLeadTimeMinutes(),
                settings.isAllowManualRideCreation(),
                settings.isAllowRoundTripRides(),
                true,
                settings.getDefaultInvoiceDueDays(),
                settings.getDefaultNotificationPreferencesSummary(),
                true,
                true,
                true,
                true,
                true,
                true,
                settings.getExpiringSoonThresholdDays(),
                settings.getInvoicePrefix(),
                settings.getPaymentPrefix(),
                settings.getPricingRulePrefix(),
                settings.isTaxEnabled(),
                settings.getDefaultTaxRate(),
                settings.isAllowManualInvoiceOverrides(),
                settings.getDisplayName(),
                settings.getCompanyLogoUrl(),
                settings.getFaviconUrl(),
                settings.getWebsite(),
                settings.getCustomLoginWelcomeText(),
                settings.getCustomFooterText(),
                settings.getPrimaryColor(),
                settings.getSecondaryColor(),
                settings.getAccentColor(),
                calculateProfileCompleteness(tenant, settings),
                settings.getCreatedBy(),
                settings.getCreatedAt(),
                settings.getUpdatedBy(),
                settings.getUpdatedAt());
    }

    private int calculateProfileCompleteness(Tenant tenant, TenantSettings settings) {
        List<Boolean> checks = List.of(
                hasText(tenant.getCompanyName()),
                hasText(tenant.getLegalName()),
                hasText(tenant.getEmail()),
                hasText(tenant.getPhone()),
                hasText(tenant.getAddressLine1()),
                hasText(tenant.getCity()),
                hasText(tenant.getState()),
                hasText(tenant.getZipCode()),
                hasText(tenant.getCountry()),
                hasText(settings.getTimezone()),
                hasText(settings.getCurrency()),
                hasText(settings.getInvoicePrefix()),
                hasText(settings.getPaymentPrefix()),
                hasText(settings.getPricingRulePrefix()),
                hasText(settings.getDefaultNotificationPreferencesSummary()),
                hasText(settings.getDisplayName()),
                hasText(settings.getWebsite()));
        long completed = checks.stream().filter(Boolean::booleanValue).count();
        return (int) Math.round((completed * 100.0) / checks.size());
    }

    private Object snapshot(Tenant tenant, TenantSettings settings) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("tenantId", tenant.getId());
        values.put("companyName", tenant.getCompanyName());
        values.put("legalName", tenant.getLegalName());
        values.put("supportEmail", tenant.getEmail());
        values.put("supportPhone", tenant.getPhone());
        values.put("timezone", settings.getTimezone());
        values.put("currency", settings.getCurrency());
        values.put("defaultRideLeadTimeMinutes", settings.getDefaultRideLeadTimeMinutes());
        values.put("defaultInvoiceDueDays", settings.getDefaultInvoiceDueDays());
        values.put("invoicePrefix", settings.getInvoicePrefix());
        values.put("paymentPrefix", settings.getPaymentPrefix());
        values.put("pricingRulePrefix", settings.getPricingRulePrefix());
        values.put("taxEnabled", settings.isTaxEnabled());
        values.put("defaultTaxRate", settings.getDefaultTaxRate());
        values.put("displayName", settings.getDisplayName());
        values.put("website", settings.getWebsite());
        values.put("companyLogoUrl", settings.getCompanyLogoUrl());
        values.put("primaryColor", settings.getPrimaryColor());
        values.put("secondaryColor", settings.getSecondaryColor());
        values.put("accentColor", settings.getAccentColor());
        return values;
    }

    private boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}