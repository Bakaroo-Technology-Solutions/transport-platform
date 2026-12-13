package com.transportplatform.tms.features.organization.application;

import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.any;
import static org.mockito.Mockito.anyList;
import static org.mockito.Mockito.times;

import com.transportplatform.tms.common.concurrency.WorkflowLockService;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.organization.domain.OrganizationContact;
import com.transportplatform.tms.features.organization.domain.OrganizationContactRepository;
import com.transportplatform.tms.features.organization.domain.Organization;
import com.transportplatform.tms.features.organization.domain.OrganizationContactStatus;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

class OrganizationContactServiceLockTest {

    @Test
    void primarySelectionLocksBeforeLoadingContactRows() {
        OrganizationAccessService access = mock(OrganizationAccessService.class);
        OrganizationContactRepository repository = mock(OrganizationContactRepository.class);
        OrganizationContactMapper mapper = mock(OrganizationContactMapper.class);
        AuditLogService audit = mock(AuditLogService.class);
        WorkflowLockService locks = mock(WorkflowLockService.class);
        OrganizationContact contact = mock(OrganizationContact.class);
        Organization organization = mock(Organization.class);
        when(access.requireCompanyTenantId()).thenReturn("tenant-a");
        when(access.findOrganizationContactForCompanyScope(17L)).thenReturn(contact);
        when(contact.getTenantId()).thenReturn("tenant-a");
        when(contact.getOrganization()).thenReturn(organization);
        when(organization.getId()).thenReturn(9L);
        when(contact.getId()).thenReturn(17L);
        when(contact.isPrimary()).thenReturn(false);
        when(contact.getStatus()).thenReturn(OrganizationContactStatus.ACTIVE);
        when(repository.save(contact)).thenReturn(contact);
        when(repository.findAllByTenantIdAndOrganization_IdOrderByPrimaryDescUpdatedAtDesc("tenant-a", 9L))
                .thenReturn(List.of());

        OrganizationContactService service = new OrganizationContactService(repository, access, mapper, audit, locks);
        service.setPrimaryOrganizationContact(17L);

        InOrder order = inOrder(locks, access);
        order.verify(access).requireCompanyTenantId();
        order.verify(locks).lock("tenant-a", "ORGANIZATION_CONTACT_PRIMARY", 0L);
        order.verify(access).findOrganizationContactForCompanyScope(17L);
        verify(repository).save(contact);
    }

    @Test
    void deselectingPrimaryPromotesAndAuditsAnActiveFallbackContact() {
        OrganizationAccessService access = mock(OrganizationAccessService.class);
        OrganizationContactRepository repository = mock(OrganizationContactRepository.class);
        OrganizationContactMapper mapper = new OrganizationContactMapper();
        AuditLogService audit = mock(AuditLogService.class);
        WorkflowLockService locks = mock(WorkflowLockService.class);
        Organization organization = spy(new Organization());
        doReturn(9L).when(organization).getId();
        OrganizationContact primary = contact(17L, organization, true);
        OrganizationContact fallback = contact(18L, organization, false);

        when(access.requireCompanyTenantId()).thenReturn("tenant-a");
        when(access.findOrganizationContactForCompanyScope(17L)).thenReturn(primary);
        when(repository.findAllByTenantIdAndOrganization_IdOrderByPrimaryDescUpdatedAtDesc("tenant-a", 9L))
                .thenReturn(List.of(primary, fallback));
        when(repository.save(any(OrganizationContact.class))).thenAnswer(call -> call.getArgument(0));
        when(repository.saveAll(anyList())).thenAnswer(call -> call.getArgument(0));

        var service = new OrganizationContactService(repository, access, mapper, audit, locks);
        var request = new com.transportplatform.tms.features.organization.api.request.OrganizationContactUpsertRequest(
                "Primary", "Person", null, null, null, "5551234567", null,
                com.transportplatform.tms.features.organization.domain.OrganizationPreferredCommunicationMethod.PHONE,
                false, null);
        service.updateOrganizationContact(17L, request);

        org.junit.jupiter.api.Assertions.assertFalse(primary.isPrimary());
        org.junit.jupiter.api.Assertions.assertTrue(fallback.isPrimary());
        verify(audit, times(2)).record(any());
        verify(locks).lock("tenant-a", "ORGANIZATION_CONTACT_PRIMARY", 0L);
    }

    private static OrganizationContact contact(Long id, Organization organization, boolean primary) {
        OrganizationContact contact = spy(new OrganizationContact());
        doReturn(id).when(contact).getId();
        contact.setTenantId("tenant-a");
        contact.setOrganization(organization);
        contact.setFirstName(primary ? "Primary" : "Fallback");
        contact.setLastName("Person");
        contact.setStatus(OrganizationContactStatus.ACTIVE);
        contact.setPrimary(primary);
        return contact;
    }
}
