package com.transportplatform.tms.features.rider.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.features.audit.application.AuditLogCommand;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.organization.application.OrganizationValidationService;
import com.transportplatform.tms.features.rider.api.request.RiderUpsertRequest;
import com.transportplatform.tms.features.rider.domain.Rider;
import com.transportplatform.tms.features.rider.domain.RiderGuardianRepository;
import com.transportplatform.tms.features.rider.domain.RiderRepository;
import com.transportplatform.tms.features.rider.domain.RiderStatus;
import com.transportplatform.tms.features.rider.domain.RiderType;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class RiderServiceTest {

    @Mock
    private RiderRepository riderRepository;

    @Mock
    private RiderGuardianRepository riderGuardianRepository;

    @Mock
    private RiderAccessService riderAccessService;

    @Mock
    private RiderCodeGenerator riderCodeGenerator;

    @Mock
    private OrganizationValidationService organizationValidationService;

    @Mock
    private AuditLogService auditLogService;

    @Mock
    private com.transportplatform.tms.features.settings.application.TenantServiceConfigurationService serviceConfiguration;

    @Test
    void companyRiderCreationUsesTenantScopeAndPendingDefault() {
        RiderService riderService = newRiderService();
        when(riderAccessService.requireCompanyTenantId()).thenReturn("tenant-123");
        when(riderCodeGenerator.generate("tenant-123")).thenReturn("RID-000123");
        when(riderRepository.save(any(Rider.class))).thenAnswer(invocation -> invocation.getArgument(0));

        riderService.createCompanyRider(new RiderUpsertRequest(
                RiderType.STUDENT,
                "Taylor",
                null,
                "Jordan",
                null,
                null,
                null,
                null,
                "taylor@example.com",
                "555 111 2222",
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                Set.of(),
                false,
                false,
                null,
                null,
                null,
                null,
                null,
                null,
                null));

        ArgumentCaptor<Rider> riderCaptor = ArgumentCaptor.forClass(Rider.class);
        verify(riderRepository).save(riderCaptor.capture());
        assertEquals("tenant-123", riderCaptor.getValue().getTenantId());
        assertEquals("RID-000123", riderCaptor.getValue().getRiderCode());
        assertEquals(RiderStatus.PENDING, riderCaptor.getValue().getStatus());
    }

    @Test
    void dispatcherCannotChangeMedicaidEligibilityOnRiderCreation() {
        RiderService riderService = newRiderService();
        when(riderAccessService.requireCompanyTenantId()).thenReturn("tenant-123");
        when(riderCodeGenerator.generate("tenant-123")).thenReturn("RID-000123");
        doThrow(new ApiException(
                ErrorCode.FORBIDDEN, org.springframework.http.HttpStatus.FORBIDDEN, "Forbidden"))
                .when(riderAccessService).requireTenantAdmin();

        assertThrows(ApiException.class, () -> riderService.createCompanyRider(riderRequest(
                true, LocalDate.of(2026, 12, 31))));

        verify(riderRepository, never()).save(any(Rider.class));
    }

    @Test
    void dispatcherCanEditRiderProfileWhenEligibilityValuesAreUnchanged() {
        RiderService riderService = newRiderService();
        Rider existing = new Rider();
        org.springframework.test.util.ReflectionTestUtils.setField(existing, "id", 42L);
        existing.setTenantId("tenant-123");
        existing.setRiderCode("RID-000042");
        existing.setRiderType(RiderType.STUDENT);
        existing.setFirstName("Taylor");
        existing.setLastName("Jordan");
        existing.setPrimaryPhone("5551112222");
        existing.setStatus(RiderStatus.ACTIVE);
        when(riderAccessService.findRiderForCompanyScope(42L)).thenReturn(existing);
        when(riderRepository.save(any(Rider.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(riderGuardianRepository.findAllByTenantIdAndRider_IdAndStatusOrderByPrimaryGuardianDescUpdatedAtDesc(
                "tenant-123", 42L, com.transportplatform.tms.features.rider.domain.RiderGuardianStatus.ACTIVE))
                .thenReturn(java.util.List.of());

        riderService.updateCompanyRider(42L, riderRequest(false, null));

        verify(riderAccessService, never()).requireTenantAdmin();
    }

    @Test
    void dispatcherCannotChangeMedicaidEligibilityOnRiderUpdate() {
        RiderService riderService = newRiderService();
        Rider existing = new Rider();
        existing.setTenantId("tenant-123");
        existing.setRiderCode("RID-000042");
        existing.setRiderType(RiderType.STUDENT);
        existing.setFirstName("Taylor");
        existing.setLastName("Jordan");
        existing.setPrimaryPhone("5551112222");
        existing.setStatus(RiderStatus.ACTIVE);
        when(riderAccessService.findRiderForCompanyScope(42L)).thenReturn(existing);
        doThrow(new ApiException(
                ErrorCode.FORBIDDEN, org.springframework.http.HttpStatus.FORBIDDEN, "Forbidden"))
                .when(riderAccessService).requireTenantAdmin();

        assertThrows(ApiException.class, () -> riderService.updateCompanyRider(
                42L, riderRequest(true, LocalDate.of(2026, 12, 31))));

        verify(riderRepository, never()).save(any(Rider.class));
    }

    @Test
    void riderAuditSnapshotIncludesEligibilityFieldsForPrivacyRedaction() {
        RiderService riderService = newRiderService();
        when(riderAccessService.requireCompanyTenantId()).thenReturn("tenant-123");
        when(riderCodeGenerator.generate("tenant-123")).thenReturn("RID-000123");
        when(riderRepository.save(any(Rider.class))).thenAnswer(invocation -> invocation.getArgument(0));

        riderService.createCompanyRider(riderRequest(true, LocalDate.of(2026, 12, 31)));

        ArgumentCaptor<AuditLogCommand> auditCaptor = ArgumentCaptor.forClass(AuditLogCommand.class);
        verify(auditLogService).record(auditCaptor.capture());
        Map<?, ?> newSnapshot = (Map<?, ?>) auditCaptor.getValue().newValue();
        assertEquals(true, newSnapshot.get("medicaidEligibilityVerified"));
        assertEquals(LocalDate.of(2026, 12, 31), newSnapshot.get("medicaidEligibilityThrough"));
    }

    private RiderService newRiderService() {
        RiderService riderService = new RiderService(
                riderRepository,
                riderGuardianRepository,
                new RiderMapper(),
                new RiderGuardianMapper(),
                riderAccessService,
                riderCodeGenerator,
                organizationValidationService,
                auditLogService,
                Clock.fixed(Instant.parse("2026-03-31T12:00:00Z"), ZoneOffset.UTC),
                org.mockito.Mockito.mock(com.transportplatform.tms.common.privacy.PhiCipher.class),
                serviceConfiguration);
        org.springframework.test.util.ReflectionTestUtils.setField(
                riderService,
                "entitlements",
                org.mockito.Mockito.mock(com.transportplatform.tms.features.saas.application.TenantEntitlementService.class));
        return riderService;
    }

    private RiderUpsertRequest riderRequest(Boolean medicaidVerified, LocalDate medicaidThrough) {
        return new RiderUpsertRequest(
                RiderType.STUDENT,
                "Taylor",
                null,
                "Jordan",
                null,
                medicaidVerified,
                medicaidThrough,
                null,
                "taylor@example.com",
                "555 111 2222",
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                Set.of(),
                false,
                false,
                null,
                null,
                null,
                null,
                null,
                null,
                null);
    }
}