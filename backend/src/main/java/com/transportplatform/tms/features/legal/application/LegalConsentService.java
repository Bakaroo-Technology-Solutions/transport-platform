package com.transportplatform.tms.features.legal.application;

import tools.jackson.databind.ObjectMapper;
import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.features.legal.api.LegalConsentRequest;
import com.transportplatform.tms.features.legal.api.LegalConsentStatusResponse;
import com.transportplatform.tms.features.legal.api.LegalDocument;
import com.transportplatform.tms.features.legal.api.LegalDocumentSection;
import java.io.IOException;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LegalConsentService {
    private static final String PRIVACY_POLICY = "PRIVACY_POLICY";
    private static final String TERMS_OF_USE = "TERMS_OF_USE";
    private static final List<String> DOCUMENT_IDS = List.of(PRIVACY_POLICY, TERMS_OF_USE);

    private final JdbcTemplate db;
    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final Map<String, LegalDocument> fallbackDocuments;

    public LegalConsentService(JdbcTemplate db, ObjectMapper objectMapper, Clock clock) {
        this.db = db;
        this.objectMapper = objectMapper;
        this.clock = clock;
        List<LegalDocument> documents = List.of(
                readDocument(objectMapper, "legal/privacy-policy.json"),
                readDocument(objectMapper, "legal/terms-of-use.json"));
        this.fallbackDocuments = documents.stream().collect(java.util.stream.Collectors.toUnmodifiableMap(
                LegalDocument::id, document -> document));
        if (!fallbackDocuments.keySet().containsAll(DOCUMENT_IDS)) {
            throw new IllegalStateException("Current legal documents must include a privacy policy and terms of use.");
        }
    }

    public List<LegalDocument> currentDocuments() {
        return DOCUMENT_IDS.stream().map(this::currentDocument).toList();
    }

    public LegalDocument currentDocument(String documentId) {
        LegalDocument fallback = fallbackDocuments.get(documentId);
        if (fallback == null) {
            throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                    "The legal document was not found.");
        }
        List<Map<String, Object>> rows = db.queryForList("""
                SELECT version_number, title, effective_date, draft, draft_notice, sections_json
                FROM legal_document_versions
                WHERE document_type=?
                ORDER BY version_number DESC
                LIMIT 1
                """, documentId);
        if (rows.isEmpty()) return fallback;
        Map<String, Object> row = rows.getFirst();
        return new LegalDocument(
                documentId,
                Long.toString(((Number) row.get("version_number")).longValue()),
                (String) row.get("title"),
                (String) row.get("effective_date"),
                booleanValue(row.get("draft")),
                (String) row.get("draft_notice"),
                readSections(row.get("sections_json")));
    }

    public String currentVersion(String documentId) {
        LegalDocument fallback = fallbackDocuments.get(documentId);
        if (fallback == null) {
            throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                    "The legal document was not found.");
        }
        List<Map<String, Object>> rows = db.queryForList("""
                SELECT version_number
                FROM legal_document_versions
                WHERE document_type=?
                ORDER BY version_number DESC
                LIMIT 1
                """, documentId);
        if (rows.isEmpty()) return fallback.version();
        return Long.toString(((Number) rows.getFirst().get("version_number")).longValue());
    }

    public LegalConsentStatusResponse status(long userId) {
        return status(userId, true);
    }

    public LegalConsentStatusResponse status(long userId, boolean consentApplies) {
        String privacyVersion = currentVersion(PRIVACY_POLICY);
        String termsVersion = currentVersion(TERMS_OF_USE);
        boolean privacyAccepted = consentApplies && isAccepted(userId, PRIVACY_POLICY, privacyVersion);
        boolean termsAccepted = consentApplies && isAccepted(userId, TERMS_OF_USE, termsVersion);
        return new LegalConsentStatusResponse(
                privacyVersion,
                termsVersion,
                privacyAccepted,
                termsAccepted,
                consentApplies && (!privacyAccepted || !termsAccepted));
    }

    public boolean hasAcceptedCurrentDocuments(long userId) {
        String privacyVersion = currentVersion(PRIVACY_POLICY);
        String termsVersion = currentVersion(TERMS_OF_USE);
        Long count = db.queryForObject("""
                SELECT COUNT(DISTINCT document_type)
                FROM user_legal_consents
                WHERE app_user_id=?
                  AND ((document_type=? AND document_version=?)
                    OR (document_type=? AND document_version=?))
                """, Long.class, userId,
                PRIVACY_POLICY, privacyVersion,
                TERMS_OF_USE, termsVersion);
        return count != null && count == 2;
    }

    @Transactional
    public LegalConsentStatusResponse accept(long userId, String tenantId, String clientPlatform,
            LegalConsentRequest request) {
        if (!Boolean.TRUE.equals(request.privacyAccepted()) || !Boolean.TRUE.equals(request.termsAccepted())) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "You must accept both the current Privacy Policy and Terms of Use to continue.");
        }
        String currentPrivacyVersion = currentVersion(PRIVACY_POLICY);
        String currentTermsVersion = currentVersion(TERMS_OF_USE);
        if (!currentPrivacyVersion.equals(request.privacyVersion())
                || !currentTermsVersion.equals(request.termsVersion())) {
            throw new ApiException(ErrorCode.RESOURCE_CONFLICT, HttpStatus.CONFLICT,
                    "The legal documents changed. Review the current versions and submit your acceptance again.");
        }

        LocalDateTime acceptedAt = LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
        recordAcceptance(userId, tenantId, PRIVACY_POLICY, currentPrivacyVersion, acceptedAt, clientPlatform);
        recordAcceptance(userId, tenantId, TERMS_OF_USE, currentTermsVersion, acceptedAt, clientPlatform);
        return status(userId);
    }

    private boolean isAccepted(long userId, String documentType, String version) {
        Long count = db.queryForObject(
                "SELECT COUNT(*) FROM user_legal_consents WHERE app_user_id=? AND document_type=? AND document_version=?",
                Long.class, userId, documentType, version);
        return count != null && count > 0;
    }

    private void recordAcceptance(long userId, String tenantId, String documentType, String version,
            LocalDateTime acceptedAt, String clientPlatform) {
        db.update("""
                INSERT INTO user_legal_consents
                    (app_user_id, tenant_id, document_type, document_version, accepted_at, client_platform)
                VALUES (?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE accepted_at=accepted_at
                """, userId, tenantId, documentType, version, acceptedAt, clientPlatform);
    }

    private boolean booleanValue(Object value) {
        return value instanceof Boolean booleanValue
                ? booleanValue
                : value instanceof Number number && number.intValue() != 0;
    }

    private List<LegalDocumentSection> readSections(Object raw) {
        try {
            String json = raw instanceof String text ? text
                    : raw instanceof byte[] bytes ? new String(bytes, java.nio.charset.StandardCharsets.UTF_8)
                    : objectMapper.writeValueAsString(raw);
            return objectMapper.readValue(json, objectMapper.getTypeFactory()
                    .constructCollectionType(List.class, LegalDocumentSection.class));
        } catch (tools.jackson.core.JacksonException error) {
            throw new IllegalStateException("Could not load the current legal document sections.", error);
        }
    }

    private LegalDocument readDocument(ObjectMapper objectMapper, String path) {
        try (var input = new ClassPathResource(path).getInputStream()) {
            return objectMapper.readValue(input, LegalDocument.class);
        } catch (IOException error) {
            throw new IllegalStateException("Could not load current legal document: " + path, error);
        }
    }
}
