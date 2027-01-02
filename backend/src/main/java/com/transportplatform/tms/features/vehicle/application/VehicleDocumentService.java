package com.transportplatform.tms.features.vehicle.application;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.response.PageResponse;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.audit.application.AuditLogCommand;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.vehicle.api.request.VehicleDocumentReviewRequest;
import com.transportplatform.tms.features.vehicle.api.request.VehicleDocumentUpsertRequest;
import com.transportplatform.tms.features.vehicle.api.response.VehicleDocumentResponse;
import com.transportplatform.tms.features.vehicle.domain.Vehicle;
import com.transportplatform.tms.features.vehicle.domain.VehicleDocument;
import com.transportplatform.tms.features.vehicle.domain.VehicleDocumentRepository;
import com.transportplatform.tms.features.vehicle.domain.VehicleDocumentStatus;
import com.transportplatform.tms.features.vehicle.domain.VehicleDocumentType;
import com.transportplatform.tms.features.vehicle.domain.VehicleDocumentVerificationStatus;
import com.transportplatform.tms.features.notification.application.NotificationEventService;
import com.transportplatform.tms.features.role.application.TransactionalStaffAuthorizationService;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class VehicleDocumentService {
    @org.springframework.beans.factory.annotation.Autowired private com.transportplatform.tms.features.settings.application.TenantTimeService tenantTime;


    private final VehicleDocumentRepository vehicleDocumentRepository;
    private final VehicleAccessService vehicleAccessService;
    private final VehicleDocumentMapper vehicleDocumentMapper;
    private final CurrentAuthenticatedUserService currentAuthenticatedUserService;
    private final AuditLogService auditLogService;
    private final NotificationEventService notificationEventService;
    @org.springframework.beans.factory.annotation.Autowired private VehicleDocumentStorageService storage;
    private final Clock clock;
    private final TransactionalStaffAuthorizationService transactionalAuthorizationService;

    public VehicleDocumentService(VehicleDocumentRepository vehicleDocumentRepository,
            VehicleAccessService vehicleAccessService,
            VehicleDocumentMapper vehicleDocumentMapper,
            CurrentAuthenticatedUserService currentAuthenticatedUserService,
            AuditLogService auditLogService,
            NotificationEventService notificationEventService,
            Clock clock,
            TransactionalStaffAuthorizationService transactionalAuthorizationService) {
        this.vehicleDocumentRepository = vehicleDocumentRepository;
        this.vehicleAccessService = vehicleAccessService;
        this.vehicleDocumentMapper = vehicleDocumentMapper;
        this.currentAuthenticatedUserService = currentAuthenticatedUserService;
        this.auditLogService = auditLogService;
        this.notificationEventService = notificationEventService;
        this.clock = clock;
        this.transactionalAuthorizationService = transactionalAuthorizationService;
    }

    @Transactional(readOnly = true)
    public PageResponse<VehicleDocumentResponse> searchCompanyVehicleDocuments(Long vehicleId,
            VehicleDocumentType documentType,
            VehicleDocumentVerificationStatus verificationStatus,
            VehicleDocumentStatus status,
            int page,
            int size) {
        Vehicle vehicle = vehicleAccessService.findVehicleForCompanyScope(vehicleId);
        var pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "updatedAt"));
        var result = vehicleDocumentRepository.findAll(
                VehicleDocumentSpecifications.search(vehicle.getTenantId(), vehicle.getId(), documentType,
                        verificationStatus, status),
                pageable);
        return PageResponse.from(result.map(vehicleDocumentMapper::toResponse));
    }

    @Transactional(readOnly = true)
    public VehicleDocumentResponse getCompanyVehicleDocument(Long documentId) {
        return vehicleDocumentMapper.toResponse(findDocument(documentId));
    }

    @Transactional
    public VehicleDocumentResponse createCompanyVehicleDocument(Long vehicleId, VehicleDocumentUpsertRequest request) {
        transactionalAuthorizationService.requirePermission(TransportPermission.VEHICLE_DOCUMENT_CREATE);
        Vehicle vehicle = vehicleAccessService.findVehicleForCompanyScope(vehicleId);
        validateRequest(request);
        VehicleDocument document = new VehicleDocument();
        document.setFileName("Awaiting upload");
        vehicleDocumentMapper.apply(document, request);
        document.setVehicle(vehicle);
        document.setTenantId(vehicle.getTenantId());
        document.setStatus(VehicleDocumentStatus.ACTIVE);
        document.setVerificationStatus(resolveStoredVerificationStatus(request.expiryDate()));
        document.setUploadedBy(currentAuthenticatedUserService.requireCurrentUser().username());
        document.setUploadedAt(Instant.now(clock));
        VehicleDocument saved = vehicleDocumentRepository.saveAndFlush(document);
        recordAudit(saved, "CREATED", "Vehicle document " + saved.getDocumentType().name() + " was created.", null,
                snapshot(saved));
        return vehicleDocumentMapper.toResponse(saved);
    }

    @Transactional
    public VehicleDocumentResponse uploadCompanyVehicleDocument(Long vehicleId, VehicleDocumentType type,
            String number, String authority, LocalDate issued, LocalDate expires, String notes,
            org.springframework.web.multipart.MultipartFile file) {
        transactionalAuthorizationService.requirePermission(TransportPermission.VEHICLE_DOCUMENT_UPLOAD);
        Vehicle vehicle = vehicleAccessService.findVehicleForCompanyScope(vehicleId);
        if (type != VehicleDocumentType.VEHICLE_PHOTO)
            com.transportplatform.tms.features.driver.application.DriverDocumentMetadata.requireComplete(number, authority, issued, expires);
        if (issued != null && issued.isAfter(tenantTime.today(vehicle.getTenantId())))
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Issue date cannot be in the future.");
        String path = storage.store(vehicle.getTenantId(), vehicleId, file);
        VehicleDocument document = new VehicleDocument();
        document.setTenantId(vehicle.getTenantId()); document.setVehicle(vehicle); document.setDocumentType(type);
        document.setFileName(java.nio.file.Path.of(path).getFileName().toString());
        document.setOriginalFileName(com.transportplatform.tms.features.driver.application.DriverDocumentStorageService.safeOriginalName(file.getOriginalFilename()));
        document.setContentType(file.getContentType()); document.setStoragePath(path);
        document.setDocumentNumber(number); document.setIssuingAuthority(authority);
        document.setIssueDate(issued); document.setExpiryDate(expires); document.setNotes(notes);
        document.setStatus(VehicleDocumentStatus.ACTIVE);
        document.setVerificationStatus(resolveStoredVerificationStatus(expires));
        document.setUploadedBy(currentAuthenticatedUserService.requireCurrentUser().username()); document.setUploadedAt(clock.instant());
        var saved = vehicleDocumentRepository.saveAndFlush(document);
        recordAudit(saved, "UPLOADED", "Vehicle document uploaded for review.", null, snapshot(saved));
        return vehicleDocumentMapper.toResponse(saved);
    }

    @Transactional(readOnly = true)
    public com.transportplatform.tms.features.driver.application.StoredDriverDocumentFile loadCompanyVehicleDocumentFile(Long id) {
        var document = findDocument(id);
        return storage.load(document.getTenantId(), document.getVehicle().getId(), document.getStoragePath(),
                document.getOriginalFileName(), document.getContentType());
    }

    @Transactional
    public VehicleDocumentResponse updateCompanyVehicleDocument(Long documentId, VehicleDocumentUpsertRequest request) {
        transactionalAuthorizationService.requirePermission(TransportPermission.VEHICLE_DOCUMENT_UPDATE);
        VehicleDocument document = findDocument(documentId);
        requireVersion(document, request.version());
        validateRequest(request);
        Object oldSnapshot = snapshot(document);
        vehicleDocumentMapper.apply(document, request);
        document.setVerifiedFileSha256(null);
        document.setVerificationStatus(resolveStoredVerificationStatus(request.expiryDate()));
        VehicleDocument saved = vehicleDocumentRepository.saveAndFlush(document);
        recordAudit(saved, "UPDATED", "Vehicle document " + saved.getDocumentType().name() + " was updated.",
                oldSnapshot, snapshot(saved));
        return vehicleDocumentMapper.toResponse(saved);
    }

    @Transactional
    public VehicleDocumentResponse verifyCompanyVehicleDocument(Long documentId, VehicleDocumentReviewRequest request) {
        transactionalAuthorizationService.requirePermission(TransportPermission.VEHICLE_DOCUMENT_REVIEW);
        VehicleDocument document = findDocument(documentId);
        requireVersion(document, request.version());
        if (document.getDocumentType() != VehicleDocumentType.VEHICLE_PHOTO)
            com.transportplatform.tms.features.driver.application.DriverDocumentMetadata.requireComplete(
                document.getDocumentNumber(), document.getIssuingAuthority(), document.getIssueDate(), document.getExpiryDate());
        String evidenceHash = com.transportplatform.tms.features.driver.application.DocumentReviewEvidence.hash(storage.load(document.getTenantId(), document.getVehicle().getId(), document.getStoragePath(),
                document.getOriginalFileName(), document.getContentType()));
        if (document.getIssueDate() != null && document.getIssueDate().isAfter(tenantTime.today(document.getTenantId())))
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Issue date cannot be in the future.");
        VehicleDocumentStatusWorkflow.ensureCanVerify(document, tenantTime.today(currentAuthenticatedUserService.requireCurrentUser().tenantId()));
        Object oldSnapshot = snapshot(document);
        document.setVerifiedFileSha256(evidenceHash);
        document.setVerificationStatus(VehicleDocumentVerificationStatus.VERIFIED);
        if (request.notes() != null && !request.notes().isBlank()) {
            document.setNotes(request.notes().trim());
        }
        VehicleDocument saved = vehicleDocumentRepository.saveAndFlush(document);
        recordAudit(saved, "VERIFIED", "Vehicle document " + saved.getDocumentType().name() + " was verified.",
                oldSnapshot, snapshot(saved));
        notificationEventService.publishVehicleDocumentVerified(saved);
        return vehicleDocumentMapper.toResponse(saved);
    }

    @Transactional
    public VehicleDocumentResponse rejectCompanyVehicleDocument(Long documentId, VehicleDocumentReviewRequest request) {
        transactionalAuthorizationService.requirePermission(TransportPermission.VEHICLE_DOCUMENT_REVIEW);
        VehicleDocument document = findDocument(documentId);
        requireVersion(document, request.version());
        VehicleDocumentStatusWorkflow.ensureCanReject(document);
        if (request.notes() == null || request.notes().isBlank()) {
            throw new ApiException(
                    ErrorCode.VALIDATION_FAILED,
                    HttpStatus.BAD_REQUEST,
                    "Notes are required when rejecting a vehicle document.");
        }
        Object oldSnapshot = snapshot(document);
        document.setVerificationStatus(VehicleDocumentVerificationStatus.REJECTED);
        document.setNotes(request.notes().trim());
        VehicleDocument saved = vehicleDocumentRepository.saveAndFlush(document);
        recordAudit(saved, "REJECTED", "Vehicle document " + saved.getDocumentType().name() + " was rejected.",
                oldSnapshot, snapshot(saved));
        notificationEventService.publishVehicleDocumentRejected(saved);
        return vehicleDocumentMapper.toResponse(saved);
    }

    @Transactional
    public VehicleDocumentResponse activateCompanyVehicleDocument(Long documentId) {
        transactionalAuthorizationService.requirePermission(TransportPermission.VEHICLE_DOCUMENT_ACTIVATE);
        VehicleDocument document = findDocument(documentId);
        VehicleDocumentStatusWorkflow.ensureCanActivate(document);
        Object oldSnapshot = snapshot(document);
        document.setStatus(VehicleDocumentStatus.ACTIVE);
        if (document.getExpiryDate() != null && document.getExpiryDate().isBefore(tenantTime.today(currentAuthenticatedUserService.requireCurrentUser().tenantId()))) {
            document.setVerificationStatus(VehicleDocumentVerificationStatus.EXPIRED);
        }
        VehicleDocument saved = vehicleDocumentRepository.saveAndFlush(document);
        recordAudit(saved, "ACTIVATED", "Vehicle document " + saved.getDocumentType().name() + " was activated.",
                oldSnapshot, snapshot(saved));
        return vehicleDocumentMapper.toResponse(saved);
    }

    @Transactional
    public VehicleDocumentResponse archiveCompanyVehicleDocument(Long documentId) {
        transactionalAuthorizationService.requirePermission(TransportPermission.VEHICLE_DOCUMENT_ARCHIVE);
        VehicleDocument document = findDocument(documentId);
        VehicleDocumentStatusWorkflow.ensureCanArchive(document);
        Object oldSnapshot = snapshot(document);
        document.setStatus(VehicleDocumentStatus.ARCHIVED);
        VehicleDocument saved = vehicleDocumentRepository.saveAndFlush(document);
        recordAudit(saved, "ARCHIVED", "Vehicle document " + saved.getDocumentType().name() + " was archived.",
                oldSnapshot, snapshot(saved));
        return vehicleDocumentMapper.toResponse(saved);
    }

    private VehicleDocument findDocument(Long documentId) {
        String tenantId = vehicleAccessService.requireCompanyTenantId();
        return vehicleDocumentRepository.findByIdAndTenantId(documentId, tenantId)
                .orElseThrow(() -> new ApiException(
                        ErrorCode.RESOURCE_NOT_FOUND,
                        HttpStatus.NOT_FOUND,
                        "Vehicle document was not found."));
    }

    private void requireVersion(VehicleDocument document, Long expected) {
        if (expected == null || expected != document.getVersion())
            throw new ApiException(ErrorCode.RESOURCE_CONFLICT, HttpStatus.CONFLICT,
                    "This document changed. Refresh it and review the latest attachment before saving.");
    }

    private void validateRequest(VehicleDocumentUpsertRequest request) {
        if (request.issueDate() != null && request.issueDate().isAfter(tenantTime.today(currentAuthenticatedUserService.requireCurrentUser().tenantId())))
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Issue date cannot be in the future.");
        if (request.issueDate() != null && request.expiryDate() != null
                && request.expiryDate().isBefore(request.issueDate())) {
            throw new ApiException(
                    ErrorCode.VALIDATION_FAILED,
                    HttpStatus.BAD_REQUEST,
                    "Document expiry date cannot be earlier than the issue date.");
        }
    }

    private VehicleDocumentVerificationStatus resolveStoredVerificationStatus(LocalDate expiryDate) {
        if (expiryDate != null && expiryDate.isBefore(tenantTime.today(currentAuthenticatedUserService.requireCurrentUser().tenantId()))) {
            return VehicleDocumentVerificationStatus.EXPIRED;
        }
        return VehicleDocumentVerificationStatus.PENDING;
    }

    private void recordAudit(VehicleDocument document, String action, String summary, Object oldValue,
            Object newValue) {
        auditLogService.record(new AuditLogCommand(
                null,
                document.getTenantId(),
                "VEHICLE_DOCUMENT",
                action,
                "VEHICLE_DOCUMENT",
                resolveEntityId(document),
                summary,
                oldValue,
                newValue));
    }

    private String resolveEntityId(VehicleDocument document) {
        if (document.getId() != null) {
            return document.getId().toString();
        }
        return document.getFileName();
    }

    private Object snapshot(VehicleDocument document) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("id", document.getId());
        values.put("version", document.getVersion());
        values.put("verifiedFileSha256", document.getVerifiedFileSha256());
        values.put("vehicleId", document.getVehicle().getId());
        values.put("tenantId", document.getTenantId());
        values.put("documentType", document.getDocumentType() == null ? null : document.getDocumentType().name());
        values.put("status", document.getStatus() == null ? null : document.getStatus().name());
        values.put("verificationStatus",
                document.getVerificationStatus() == null ? null : document.getVerificationStatus().name());
        values.put("fileName", document.getFileName());
        values.put("documentNumber", document.getDocumentNumber());
        values.put("expiryDate", document.getExpiryDate());
        return values;
    }
}