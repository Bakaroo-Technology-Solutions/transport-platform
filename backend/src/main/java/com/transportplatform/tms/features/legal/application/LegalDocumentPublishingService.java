package com.transportplatform.tms.features.legal.application;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.features.legal.api.LegalDocument;
import com.transportplatform.tms.features.legal.api.LegalDocumentAdminResponse;
import com.transportplatform.tms.features.legal.api.LegalDocumentDraftRequest;
import com.transportplatform.tms.features.legal.api.LegalDocumentSection;
import com.transportplatform.tms.features.legal.api.PublishLegalDocumentRequest;
import com.transportplatform.tms.features.role.application.TransactionalStaffAuthorizationService;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LegalDocumentPublishingService {
    private static final List<String> DOCUMENT_IDS = List.of("PRIVACY_POLICY", "TERMS_OF_USE");

    private final JdbcTemplate db;
    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final LegalConsentService legalConsentService;
    private final TransactionalStaffAuthorizationService transactionalAuthorization;

    public LegalDocumentPublishingService(
            JdbcTemplate db, ObjectMapper objectMapper, Clock clock, LegalConsentService legalConsentService,
            TransactionalStaffAuthorizationService transactionalAuthorization) {
        this.db = db;
        this.objectMapper = objectMapper;
        this.clock = clock;
        this.legalConsentService = legalConsentService;
        this.transactionalAuthorization = transactionalAuthorization;
    }

    public List<LegalDocumentAdminResponse> documents() {
        return DOCUMENT_IDS.stream().map(this::document).toList();
    }

    @Transactional
    public LegalDocumentAdminResponse saveDraft(
            String documentId, LegalDocumentDraftRequest request, long platformAdminId) {
        requirePlatformPermission(TransportPermission.PLATFORM_LEGAL_DOCUMENT_UPDATE);
        requireDocumentId(documentId);
        Map<String, Object> existing = draftRow(documentId, false);
        long currentRevision = existing == null ? 0 : number(existing.get("revision"));
        if (currentRevision != request.draftRevision()) {
            throw conflict("This draft changed since it was loaded. Refresh and review the latest version.");
        }

        String sectionsJson = serializeSections(request.sections());
        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
        if (existing == null) {
            try {
                db.update("""
                        INSERT INTO legal_document_drafts
                            (document_type, revision, published_revision, title, effective_date, draft,
                             draft_notice, sections_json, updated_by, updated_at)
                        VALUES (?, 1, 0, ?, ?, ?, ?, ?, ?, ?)
                        """, documentId, request.title(), request.effectiveDate(), request.draft(),
                        request.draftNotice(), sectionsJson, platformAdminId, now);
            } catch (DuplicateKeyException error) {
                throw conflict("This draft was just created by another administrator. Refresh and review it.");
            }
        } else {
            int updated = db.update("""
                    UPDATE legal_document_drafts
                    SET revision=revision+1, title=?, effective_date=?, draft=?, draft_notice=?,
                        sections_json=?, updated_by=?, updated_at=?
                    WHERE document_type=? AND revision=?
                    """, request.title(), request.effectiveDate(), request.draft(), request.draftNotice(),
                    sectionsJson, platformAdminId, now, documentId, currentRevision);
            if (updated != 1) {
                throw conflict("This draft changed since it was loaded. Refresh and review the latest version.");
            }
        }
        return document(documentId);
    }

    @Transactional
    public LegalDocumentAdminResponse publish(
            String documentId, PublishLegalDocumentRequest request, long platformAdminId) {
        requirePlatformPermission(TransportPermission.PLATFORM_LEGAL_DOCUMENT_PUBLISH);
        requireDocumentId(documentId);
        Map<String, Object> draft = draftRow(documentId, true);
        if (draft == null || number(draft.get("revision")) != request.draftRevision()) {
            throw conflict("The saved draft changed or is missing. Refresh and review it before publishing.");
        }
        String currentVersion = legalConsentService.currentDocument(documentId).version();
        if (!currentVersion.equals(request.expectedCurrentVersion())) {
            throw conflict("The current legal document changed. Refresh and review it before publishing.");
        }

        long revision = number(draft.get("revision"));
        Long nextVersion = db.queryForObject(
                "SELECT COALESCE(MAX(version_number), 0) + 1 FROM legal_document_versions WHERE document_type=?",
                Long.class, documentId);
        LocalDateTime publishedAt = LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
        db.update("""
                INSERT INTO legal_document_versions
                    (document_type, version_number, title, effective_date, draft, draft_notice,
                     sections_json, published_by, published_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, documentId, nextVersion, draft.get("title"), draft.get("effective_date"), draft.get("draft"),
                draft.get("draft_notice"), jsonString(draft.get("sections_json")), platformAdminId, publishedAt);
        int updated = db.update("""
                UPDATE legal_document_drafts
                SET published_revision=?
                WHERE document_type=? AND revision=?
                """, revision, documentId, revision);
        if (updated != 1) {
            throw conflict("The saved draft changed while publishing. Refresh and review it before trying again.");
        }
        return document(documentId);
    }

    private LegalDocumentAdminResponse document(String documentId) {
        LegalDocument current = legalConsentService.currentDocument(documentId);
        Map<String, Object> savedDraft = draftRow(documentId, false);
        if (savedDraft == null) {
            return new LegalDocumentAdminResponse(
                    documentId, current.version(), current.title(), current.effectiveDate(),
                    current.draft(), current.draftNotice(), current.sections(), 0, 0, false, false);
        }
        long revision = number(savedDraft.get("revision"));
        long publishedRevision = number(savedDraft.get("published_revision"));
        return new LegalDocumentAdminResponse(
                documentId,
                current.version(),
                (String) savedDraft.get("title"),
                (String) savedDraft.get("effective_date"),
                booleanValue(savedDraft.get("draft")),
                (String) savedDraft.get("draft_notice"),
                readSections(savedDraft.get("sections_json")),
                revision,
                publishedRevision,
                true,
                revision != publishedRevision);
    }

    private Map<String, Object> draftRow(String documentId, boolean lock) {
        List<Map<String, Object>> rows = db.queryForList("""
                SELECT revision, published_revision, title, effective_date, draft, draft_notice, sections_json
                FROM legal_document_drafts
                WHERE document_type=?
                """ + (lock ? " FOR UPDATE" : ""), documentId);
        return rows.isEmpty() ? null : rows.getFirst();
    }

    private String serializeSections(List<LegalDocumentSection> sections) {
        try {
            return objectMapper.writeValueAsString(sections);
        } catch (JacksonException error) {
            throw new IllegalStateException("Could not save legal document sections.", error);
        }
    }

    private List<LegalDocumentSection> readSections(Object raw) {
        try {
            String json = raw instanceof String text ? text
                    : raw instanceof byte[] bytes ? new String(bytes, StandardCharsets.UTF_8)
                    : objectMapper.writeValueAsString(raw);
            return objectMapper.readValue(json, objectMapper.getTypeFactory()
                    .constructCollectionType(List.class, LegalDocumentSection.class));
        } catch (JacksonException error) {
            throw new IllegalStateException("Could not load legal document sections.", error);
        }
    }

    private String jsonString(Object raw) {
        return raw instanceof String text ? text
                : raw instanceof byte[] bytes ? new String(bytes, StandardCharsets.UTF_8)
                : serializeSections(readSections(raw));
    }

    private boolean booleanValue(Object value) {
        return value instanceof Boolean booleanValue
                ? booleanValue
                : value instanceof Number number && number.intValue() != 0;
    }

    private long number(Object value) {
        return ((Number) value).longValue();
    }

    private void requireDocumentId(String documentId) {
        if (!DOCUMENT_IDS.contains(documentId)) {
            throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                    "The legal document was not found.");
        }
    }

    private void requirePlatformPermission(TransportPermission permission) {
        if (transactionalAuthorization.requirePermission(permission).tenantId() != null) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "Platform legal-document permissions are required.");
        }
    }

    private ApiException conflict(String message) {
        return new ApiException(ErrorCode.RESOURCE_CONFLICT, HttpStatus.CONFLICT, message);
    }
}
