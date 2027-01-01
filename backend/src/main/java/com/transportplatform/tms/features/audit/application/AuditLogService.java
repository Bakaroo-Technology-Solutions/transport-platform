package com.transportplatform.tms.features.audit.application;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.response.PageResponse;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.features.audit.api.response.AuditLogResponse;
import com.transportplatform.tms.features.audit.api.response.DashboardActivityResponse;
import com.transportplatform.tms.features.audit.domain.AuditLog;
import com.transportplatform.tms.features.audit.domain.AuditLogRepository;
import com.transportplatform.tms.features.auth.domain.RoleName;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditLogService {
    @org.springframework.beans.factory.annotation.Autowired private AuditIntegrityService integrity;

    private final AuditLogRepository auditLogRepository;
    private final ObjectMapper objectMapper;

    public AuditLogService(AuditLogRepository auditLogRepository, ObjectMapper objectMapper) {
        this.auditLogRepository = auditLogRepository;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public void record(AuditLogCommand command) {
        AuditLogActor actor = resolveActor(command.actor());
        AuditLog auditLog = new AuditLog();
        auditLog.setActorUserId(actor.userId());
        auditLog.setActorEmail(null);
        auditLog.setActorName(actor.userId()==null?"System":"User #"+actor.userId());
        auditLog.setTenantId(blankToNull(command.tenantId()));
        auditLog.setModule(normalize(command.module()));
        auditLog.setAction(normalize(command.action()));
        auditLog.setEntityType(normalize(command.entityType()));
        auditLog.setEntityId(command.entityId());
        auditLog.setSummary(com.transportplatform.tms.common.privacy.PrivacyMinimizer.summary(normalize(command.entityType()),normalize(command.action())));
        auditLog.setOldValueJson(writeJson(command.oldValue()));
        auditLog.setNewValueJson(command.newValue()==null?null:writeJson(com.transportplatform.tms.common.privacy.PrivacyMinimizer.auditWithChanges(objectMapper.valueToTree(command.oldValue()),objectMapper.valueToTree(command.newValue()))));
        auditLogRepository.saveAndFlush(auditLog);
        integrity.attest(auditLog);
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditLogResponse> search(String keyword,
            String module,
            String action,
            LocalDate createdFrom,
            LocalDate createdTo,
            int page,
            int size) {
        return search(keyword, module, action, createdFrom, createdTo, page, size, null, null);
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditLogResponse> search(String keyword, String module, String action,
            LocalDate createdFrom, LocalDate createdTo, int page, int size, String entityType, String entityId) {
        if ((entityType == null || entityType.isBlank()) != (entityId == null || entityId.isBlank())) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Entity type and ID must be provided together.");
        }
        AuditScope scope = resolveScope();
        Specification<AuditLog> specification = Specification.allOf(
                AuditLogSpecifications.entityHistory(entityType, entityId),
                AuditLogSpecifications.keyword(keyword),
                AuditLogSpecifications.module(module),
                AuditLogSpecifications.action(action),
                AuditLogSpecifications.createdAtFrom(
                        createdFrom == null ? null : createdFrom.atStartOfDay().toInstant(ZoneOffset.UTC)),
                AuditLogSpecifications.createdAtTo(
                        createdTo == null ? null : createdTo.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC)),
                scope.tenantId() == null ? Specification.allOf()
                        : AuditLogSpecifications.tenantScope(scope.tenantId()));
        return PageResponse.from(auditLogRepository.findAll(
                specification,
                PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)), Sort.by(Sort.Direction.DESC, "createdAt", "id"))).map(this::toResponse));
    }

    @Transactional(readOnly = true)
    public List<DashboardActivityResponse> getRecentPlatformActivity(int limit) {
        requirePlatformAdmin();
        return auditLogRepository.findAll(
                PageRequest.of(0, limit, Sort.by(Sort.Direction.DESC, "createdAt"))).stream()
                .map(this::toDashboardActivity)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<DashboardActivityResponse> getRecentCompanyActivity(int limit) {
        AuditScope scope = resolveScope();
        if (scope.tenantId() == null) {
            throw new ApiException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "A tenant-scoped administrator account is required to access company activity.");
        }
        return auditLogRepository.findAll(
                AuditLogSpecifications.tenantScope(scope.tenantId()),
                PageRequest.of(0, limit, Sort.by(Sort.Direction.DESC, "createdAt"))).stream()
                .map(this::toDashboardActivity)
                .toList();
    }

    private AuditLogActor resolveActor(AuditLogActor fallbackActor) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof AuthenticatedUser authenticatedUser) {
            return new AuditLogActor(authenticatedUser.id(), authenticatedUser.username(),
                    authenticatedUser.displayName());
        }
        if (fallbackActor != null) {
            return fallbackActor;
        }
        return new AuditLogActor(null, "system", "System");
    }

    private AuditScope resolveScope() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof AuthenticatedUser user)) {
            throw new ApiException(
                    ErrorCode.UNAUTHORIZED,
                    HttpStatus.UNAUTHORIZED,
                    "An authenticated user is required to access audit logs.");
        }
        boolean hasAuditPermission = user.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("PERMISSION_AUDIT_LOG_VIEW"));
        if (!hasAuditPermission) {
            throw new ApiException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "You do not have permission to access audit logs.");
        }
        if (user.tenantId() == null) {
            return new AuditScope(null);
        }
        if (!user.tenantId().isBlank()) {
            return new AuditScope(user.tenantId());
        }
        throw new ApiException(
                ErrorCode.FORBIDDEN,
                HttpStatus.FORBIDDEN,
                "You do not have permission to access audit logs.");
    }

    private void requirePlatformAdmin() {
        if (resolveScope().tenantId() != null) {
            throw new ApiException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "Platform administrator access is required.");
        }
    }

    private AuditLogResponse toResponse(AuditLog auditLog) {
        return new AuditLogResponse(
                auditLog.getId(),
                auditLog.getActorUserId(),
                auditLog.getActorUserId()==null?"System":"User #"+auditLog.getActorUserId(),
                null,
                auditLog.getTenantId(),
                auditLog.getModule(),
                auditLog.getAction(),
                auditLog.getEntityType(),
                auditLog.getEntityId(),
                com.transportplatform.tms.common.privacy.PrivacyMinimizer.summary(auditLog.getEntityType(),auditLog.getAction()),
                com.transportplatform.tms.common.privacy.PrivacyMinimizer.auditJson(objectMapper,auditLog.getOldValueJson()),
                com.transportplatform.tms.common.privacy.PrivacyMinimizer.auditNewJson(objectMapper,auditLog.getOldValueJson(),auditLog.getNewValueJson()),
                auditLog.getCreatedAt());
    }

    private DashboardActivityResponse toDashboardActivity(AuditLog auditLog) {
        return new DashboardActivityResponse(
                auditLog.getId(),
                auditLog.getCreatedAt(),
                auditLog.getActorUserId()==null?"System":"User #"+auditLog.getActorUserId(),
                null,
                auditLog.getModule(),
                auditLog.getAction(),
                auditLog.getEntityType(),
                auditLog.getEntityId(),
                com.transportplatform.tms.common.privacy.PrivacyMinimizer.summary(auditLog.getEntityType(),auditLog.getAction()),
                auditLog.getTenantId());
    }

    private String writeJson(Object value) {
        if (value == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(com.transportplatform.tms.common.privacy.PrivacyMinimizer.audit(objectMapper.valueToTree(value)));
        } catch (JacksonException exception) {
            throw new ApiException(
                    ErrorCode.INTERNAL_SERVER_ERROR,
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Audit log serialization failed.");
        }
    }

    private String normalize(String value) {
        return value == null ? null : value.trim().toUpperCase();
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private record AuditScope(String tenantId) {
    }
}