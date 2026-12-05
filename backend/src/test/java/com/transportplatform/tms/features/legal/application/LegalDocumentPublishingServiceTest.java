package com.transportplatform.tms.features.legal.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.features.legal.api.LegalDocumentDraftRequest;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.Collections;
import jakarta.validation.Validation;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

@ExtendWith(MockitoExtension.class)
class LegalDocumentPublishingServiceTest {
    @Mock private JdbcTemplate db;
    private LegalDocumentPublishingService service;

    @BeforeEach
    void setUp() {
        var mapper = new ObjectMapper().findAndRegisterModules();
        var consentService = new LegalConsentService(db, mapper, Clock.systemUTC());
        service = new LegalDocumentPublishingService(db, mapper, Clock.systemUTC(), consentService);
    }

    @Test
    void rejectsSavingAStaleDraftRevisionWithoutChangingIt() {
        when(db.queryForList(anyString(), eq("PRIVACY_POLICY")))
                .thenReturn(List.of(Map.of("revision", 4L)));
        var request = new LegalDocumentDraftRequest(
                3L, "Privacy Policy", "2027-01-01", false, null,
                List.of(new com.transportplatform.tms.features.legal.api.LegalDocumentSection(
                        "Information", List.of("Current text"))));

        ApiException error = assertThrows(
                ApiException.class, () -> service.saveDraft("PRIVACY_POLICY", request, 41L));

        assertEquals(409, error.getStatus().value());
        verify(db, never()).update(anyString(), any(Object[].class));
    }

    @Test
    void publishesSavedRevisionAsNewCurrentVersion() {
        Map<String, Object> draft = Map.of(
                "revision", 2L,
                "published_revision", 1L,
                "title", "Privacy Policy",
                "effective_date", "2027-01-01",
                "draft", false,
                "draft_notice", "",
                "sections_json", "[{\"heading\":\"Information\",\"paragraphs\":[\"Current text\"]}]");
        Map<String, Object> published = Map.of(
                "version_number", 3L,
                "title", "Privacy Policy",
                "effective_date", "2027-01-01",
                "draft", false,
                "draft_notice", "",
                "sections_json", "[{\"heading\":\"Information\",\"paragraphs\":[\"Current text\"]}]");
        int[] draftReads = {0};
        int[] versionReads = {0};
        when(db.queryForList(anyString(), org.mockito.ArgumentMatchers.anyString())).thenAnswer(invocation -> {
            String sql = invocation.getArgument(0);
            if (sql.contains("legal_document_drafts")) {
                draftReads[0]++;
                return List.of(draftReads[0] == 1
                        ? draft
                        : Map.of("revision", 2L, "published_revision", 2L, "title", "Privacy Policy",
                                "effective_date", "2027-01-01", "draft", false, "draft_notice", "",
                                "sections_json", draft.get("sections_json")));
            }
            versionReads[0]++;
            return versionReads[0] == 1 ? List.of() : List.of(published);
        });
        when(db.queryForObject(contains("MAX(version_number)"), eq(Long.class), eq("PRIVACY_POLICY")))
                .thenReturn(2L);
        when(db.update(anyString(), any(Object[].class))).thenReturn(1);

        var result = service.publish(
                "PRIVACY_POLICY",
                new com.transportplatform.tms.features.legal.api.PublishLegalDocumentRequest(2L, "2026-12-04-draft.2"),
                41L);

        assertEquals("3", result.version());
        assertEquals(2L, result.publishedRevision());
        assertEquals(false, result.hasUnpublishedChanges());
        verify(db).update(contains("INSERT INTO legal_document_versions"), any(Object[].class));
    }

    @Test
    void rejectsNullSectionsAtTheRequestBoundary() {
        var request = new LegalDocumentDraftRequest(
                0L, "Privacy Policy", "2027-01-01", false, null, Collections.singletonList(null));
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var violations = factory.getValidator().validate(request);
            assertTrue(violations.stream().anyMatch(
                    violation -> violation.getPropertyPath().toString().contains("sections")));
        }
    }
}
