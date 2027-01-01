package com.transportplatform.tms.features.tenant.application;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.response.PageResponse;
import com.transportplatform.tms.features.audit.application.AuditLogCommand;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.auth.application.AuthSessionService;
import com.transportplatform.tms.features.tenant.api.request.TenantUpsertRequest;
import com.transportplatform.tms.features.subscriptionbilling.application.SubscriptionProvisioningService;
import com.transportplatform.tms.features.role.application.TransactionalStaffAuthorizationService;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import com.transportplatform.tms.features.tenant.api.response.TenantResponse;
import com.transportplatform.tms.features.tenant.domain.Tenant;
import com.transportplatform.tms.features.tenant.domain.TenantRepository;
import com.transportplatform.tms.features.tenant.domain.TenantStatus;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TenantService {

    private final SubscriptionProvisioningService subscriptions;
    private final TenantRepository tenantRepository;
    private final TenantMapper tenantMapper;
    private final AuditLogService auditLogService;
    private final TenantResourceProvisioningService tenantResourceProvisioningService;
    private final AuthSessionService authSessionService;
    private final TransactionalStaffAuthorizationService transactionalAuthorization;

    public TenantService(TenantRepository tenantRepository, TenantMapper tenantMapper,
            AuditLogService auditLogService, TenantResourceProvisioningService tenantResourceProvisioningService,
            AuthSessionService authSessionService, SubscriptionProvisioningService subscriptions,
            TransactionalStaffAuthorizationService transactionalAuthorization) {
        this.subscriptions = subscriptions;
        this.tenantRepository = tenantRepository;
        this.tenantMapper = tenantMapper;
        this.auditLogService = auditLogService;
        this.tenantResourceProvisioningService = tenantResourceProvisioningService;
        this.authSessionService = authSessionService;
        this.transactionalAuthorization = transactionalAuthorization;
    }

    @Transactional(readOnly = true)
    public PageResponse<TenantResponse> search(String keyword, TenantStatus status, int page, int size) {
        var pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        var result = tenantRepository.findAll(TenantSpecifications.search(keyword, status), pageable)
                .map(tenantMapper::toResponse);
        return PageResponse.from(result);
    }

    @Transactional(readOnly = true)
    public TenantResponse getById(String tenantId) {
        return tenantMapper.toResponse(findTenant(tenantId));
    }

    @Transactional
    public TenantResponse create(TenantUpsertRequest request) {
        requirePlatformPermission(TransportPermission.PLATFORM_TENANT_CREATE);
        validateUniqueness(request, null);
        Tenant tenant = new Tenant();
        tenant.setId(UUID.randomUUID().toString());
        tenant.setStatus(TenantStatus.PENDING);
        tenantMapper.apply(tenant, request);
        Tenant saved = tenantRepository.save(tenant);
        tenantResourceProvisioningService.initialize(saved.getId());
        subscriptions.provision(saved);
        auditLogService.record(new AuditLogCommand(
                null,
                saved.getId(),
                "TENANT",
                "CREATED",
                "TENANT",
                saved.getId(),
                "Tenant " + saved.getCompanyName() + " was created.",
                null,
                snapshot(saved)));
        return tenantMapper.toResponse(saved);
    }

    @Transactional
    public TenantResponse update(String tenantId, TenantUpsertRequest request) {
        requirePlatformPermission(TransportPermission.PLATFORM_TENANT_UPDATE);
        Tenant tenant = findTenant(tenantId);
        var oldSnapshot = snapshot(tenant);
        validateUniqueness(request, tenantId);
        tenantMapper.apply(tenant, request);
        Tenant saved = tenantRepository.save(tenant);
        auditLogService.record(new AuditLogCommand(
                null,
                saved.getId(),
                "TENANT",
                "UPDATED",
                "TENANT",
                saved.getId(),
                "Tenant " + saved.getCompanyName() + " was updated.",
                oldSnapshot,
                snapshot(saved)));
        return tenantMapper.toResponse(saved);
    }

    @Transactional
    public TenantResponse activate(String tenantId) {
        requirePlatformPermission(TransportPermission.PLATFORM_TENANT_REACTIVATE);
        Tenant tenant = findTenant(tenantId);
        TenantStatusWorkflow.ensureCanActivate(tenant.getStatus());
        tenantResourceProvisioningService.ensureReadyForActivation(tenant.getId());
        var oldSnapshot = snapshot(tenant);
        tenant.setStatus(TenantStatus.ACTIVE);
        Tenant saved = tenantRepository.save(tenant);
        auditLogService.record(new AuditLogCommand(
                null,
                saved.getId(),
                "TENANT",
                "ACTIVATED",
                "TENANT",
                saved.getId(),
                "Tenant " + saved.getCompanyName() + " was activated.",
                oldSnapshot,
                snapshot(saved)));
        return tenantMapper.toResponse(saved);
    }

    @Transactional
    public TenantResponse suspend(String tenantId) {
        requirePlatformPermission(TransportPermission.PLATFORM_TENANT_SUSPEND);
        Tenant tenant = findTenant(tenantId);
        TenantStatusWorkflow.ensureCanSuspend(tenant.getStatus());
        var oldSnapshot = snapshot(tenant);
        tenant.setStatus(TenantStatus.SUSPENDED);
        Tenant saved = tenantRepository.save(tenant);
        authSessionService.revokeAllForTenant(saved.getId());
        auditLogService.record(new AuditLogCommand(
                null,
                saved.getId(),
                "TENANT",
                "SUSPENDED",
                "TENANT",
                saved.getId(),
                "Tenant " + saved.getCompanyName() + " was suspended.",
                oldSnapshot,
                snapshot(saved)));
        return tenantMapper.toResponse(saved);
    }

    @Transactional
    public Tenant createFromApplication(Tenant tenant) {
        Tenant saved = tenantRepository.save(tenant);
        tenantResourceProvisioningService.initialize(saved.getId());
        subscriptions.provision(saved);
        return saved;
    }

    private Tenant findTenant(String tenantId) {
        return tenantRepository.findById(tenantId)
                .orElseThrow(() -> new ApiException(
                        ErrorCode.RESOURCE_NOT_FOUND,
                        HttpStatus.NOT_FOUND,
                        "Tenant was not found."));
    }

    private void requirePlatformPermission(TransportPermission permission) {
        if (transactionalAuthorization.requirePermission(permission).tenantId() != null) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "A platform tenant-management permission is required.");
        }
    }

    private void validateUniqueness(TenantUpsertRequest request, String tenantId) {
        boolean tenantCodeExists = tenantId == null
                ? tenantRepository.existsByTenantCodeIgnoreCase(request.tenantCode().trim())
                : tenantRepository.existsByTenantCodeIgnoreCaseAndIdNot(request.tenantCode().trim(), tenantId);
        if (tenantCodeExists) {
            throw new ApiException(
                    ErrorCode.RESOURCE_CONFLICT,
                    HttpStatus.CONFLICT,
                    "Tenant code is already in use.");
        }

        boolean legalNameExists = tenantId == null
                ? tenantRepository.existsByLegalNameIgnoreCase(request.legalName().trim())
                : tenantRepository.existsByLegalNameIgnoreCaseAndIdNot(request.legalName().trim(), tenantId);
        if (legalNameExists) {
            throw new ApiException(
                    ErrorCode.RESOURCE_CONFLICT,
                    HttpStatus.CONFLICT,
                    "Legal name is already in use.");
        }
    }

    private Object snapshot(Tenant tenant) {
        java.util.Map<String, Object> values = new java.util.LinkedHashMap<>();
        values.put("id", tenant.getId());
        values.put("tenantCode", tenant.getTenantCode());
        values.put("companyName", tenant.getCompanyName());
        values.put("status", tenant.getStatus() == null ? null : tenant.getStatus().name());
        values.put("subscriptionPlan", tenant.getSubscriptionPlan());
        return values;
    }
}
