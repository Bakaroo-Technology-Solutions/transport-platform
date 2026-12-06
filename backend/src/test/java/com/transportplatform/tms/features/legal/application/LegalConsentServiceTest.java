package com.transportplatform.tms.features.legal.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import tools.jackson.databind.ObjectMapper;
import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.features.legal.api.LegalConsentRequest;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

@ExtendWith(MockitoExtension.class)
class LegalConsentServiceTest {
    private static final String PRIVACY_VERSION = "2026-12-04-draft.2";
    private static final String TERMS_VERSION = "2026-12-04-draft.2";

    @Mock private JdbcTemplate db;
    private LegalConsentService service;

    @BeforeEach
    void setUp() {
        service = new LegalConsentService(db, new ObjectMapper(), Clock.systemUTC());
    }

    @Test
    void requiresAcceptanceOfBothCurrentDocumentVersions() {
        when(db.queryForObject(anyString(), eq(Long.class), eq(41L), eq("PRIVACY_POLICY"), eq(PRIVACY_VERSION)))
                .thenReturn(1L);
        when(db.queryForObject(anyString(), eq(Long.class), eq(41L), eq("TERMS_OF_USE"), eq(TERMS_VERSION)))
                .thenReturn(0L);

        var status = service.status(41L);

        assertTrue(status.privacyAccepted());
        assertFalse(status.termsAccepted());
        assertTrue(status.required());
    }

    @Test
    void reportsConsentAsNotRequiredWhenItDoesNotApplyToTheAccount() {
        when(db.queryForList(anyString(), eq("PRIVACY_POLICY"))).thenReturn(List.of());
        when(db.queryForList(anyString(), eq("TERMS_OF_USE"))).thenReturn(List.of());

        var status = service.status(41L, false);

        assertFalse(status.privacyAccepted());
        assertFalse(status.termsAccepted());
        assertFalse(status.required());
    }

    @Test
    void acceptsBothCurrentDocumentsAndPersistsSeparateVersionedRecords() {
        when(db.queryForObject(anyString(), eq(Long.class), eq(41L), eq("PRIVACY_POLICY"), eq(PRIVACY_VERSION)))
                .thenReturn(1L);
        when(db.queryForObject(anyString(), eq(Long.class), eq(41L), eq("TERMS_OF_USE"), eq(TERMS_VERSION)))
                .thenReturn(1L);

        var status = service.accept(41L, "tenant-a", "MOBILE",
                new LegalConsentRequest(PRIVACY_VERSION, TERMS_VERSION, true, true));

        assertFalse(status.required());
        verify(db).update(anyString(), eq(41L), eq("tenant-a"), eq("PRIVACY_POLICY"), eq(PRIVACY_VERSION),
                org.mockito.ArgumentMatchers.any(), eq("MOBILE"));
        verify(db).update(anyString(), eq(41L), eq("tenant-a"), eq("TERMS_OF_USE"), eq(TERMS_VERSION),
                org.mockito.ArgumentMatchers.any(), eq("MOBILE"));
    }

    @Test
    void rejectsStaleDocumentVersionsWithoutRecordingAcceptance() {
        ApiException error = assertThrows(ApiException.class, () -> service.accept(41L, "tenant-a", "WEB",
                new LegalConsentRequest("old", TERMS_VERSION, true, true)));

        assertEquals(409, error.getStatus().value());
        verify(db, never()).update(anyString(), org.mockito.ArgumentMatchers.<Object[]>any());
    }

    @Test
    void servesLatestPublishedDocumentInsteadOfJsonFallback() {
        when(db.queryForList(anyString(), org.mockito.ArgumentMatchers.anyString())).thenAnswer(invocation -> {
            if ("PRIVACY_POLICY".equals(invocation.getArgument(1))) {
                return List.of(Map.of(
                        "version_number", 7L,
                        "title", "Updated privacy",
                        "effective_date", "2027-01-01",
                        "draft", false,
                        "draft_notice", "",
                        "sections_json", "[{\"heading\":\"Updated\",\"paragraphs\":[\"Current content\"]}]"));
            }
            return List.of();
        });

        var documents = service.currentDocuments();

        assertEquals("7", documents.getFirst().version());
        assertEquals("Updated privacy", documents.getFirst().title());
        assertEquals("Current content", documents.getFirst().sections().getFirst().paragraphs().getFirst());
        assertEquals(TERMS_VERSION, documents.get(1).version());
    }

    @Test
    void protectedConsentCheckReadsOnlyPublishedVersions() {
        when(db.queryForList(anyString(), eq("PRIVACY_POLICY"))).thenReturn(List.of());
        when(db.queryForList(anyString(), eq("TERMS_OF_USE"))).thenReturn(List.of());
        when(db.queryForObject(anyString(), eq(Long.class), eq(41L),
                eq("PRIVACY_POLICY"), eq(PRIVACY_VERSION), eq("TERMS_OF_USE"), eq(TERMS_VERSION)))
                .thenReturn(2L);

        assertTrue(service.hasAcceptedCurrentDocuments(41L));

        verify(db, times(2)).queryForList(
                org.mockito.ArgumentMatchers.contains("SELECT version_number"), anyString());
        verify(db, never()).queryForList(
                org.mockito.ArgumentMatchers.contains("sections_json"), anyString());
    }
}
