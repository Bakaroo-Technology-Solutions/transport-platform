package com.transportplatform.tms.features.organization.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.features.organization.domain.Contract;
import com.transportplatform.tms.features.organization.domain.ContractStatus;
import com.transportplatform.tms.features.organization.domain.OrganizationContactStatus;
import com.transportplatform.tms.features.organization.domain.OrganizationStatus;
import com.transportplatform.tms.features.organization.domain.ServiceAreaStatus;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class OrganizationLifecycleWorkflowTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 12);

    @Test
    void organizationActionsMatchAllowedPendingActiveSuspendedAndInactiveTransitions() {
        assertDoesNotThrow(() -> OrganizationStatusWorkflow.ensureCanActivate(OrganizationStatus.PENDING));
        assertDoesNotThrow(() -> OrganizationStatusWorkflow.ensureCanSuspend(OrganizationStatus.PENDING));
        assertDoesNotThrow(() -> OrganizationStatusWorkflow.ensureCanSuspend(OrganizationStatus.ACTIVE));
        assertDoesNotThrow(() -> OrganizationStatusWorkflow.ensureCanActivate(OrganizationStatus.SUSPENDED));
        assertDoesNotThrow(() -> OrganizationStatusWorkflow.ensureCanActivate(OrganizationStatus.INACTIVE));
        assertThrows(ApiException.class, () -> OrganizationStatusWorkflow.ensureCanActivate(OrganizationStatus.ACTIVE));
        assertThrows(ApiException.class, () -> OrganizationStatusWorkflow.ensureCanSuspend(OrganizationStatus.SUSPENDED));
        assertThrows(ApiException.class, () -> OrganizationStatusWorkflow.ensureCanDeactivate(OrganizationStatus.INACTIVE));
    }

    @Test
    void contractActivationHonorsEffectiveExpiryAndDateBoundaries() {
        Contract contract = new Contract();
        contract.setStatus(ContractStatus.DRAFT);
        contract.setEndDate(TODAY);
        assertDoesNotThrow(() -> ContractStatusWorkflow.ensureCanActivate(contract, TODAY));

        contract.setEndDate(TODAY.minusDays(1));
        var expired = assertThrows(ApiException.class, () -> ContractStatusWorkflow.ensureCanActivate(contract, TODAY));
        assertEquals("INVALID_STATUS_TRANSITION", expired.getErrorCode().name());

        contract.setStatus(ContractStatus.ACTIVE);
        assertEquals(ContractStatus.EXPIRED, ContractStatusWorkflow.resolveEffectiveStatus(contract, TODAY));
        assertThrows(ApiException.class, () -> ContractStatusWorkflow.ensureCanSuspend(contract, TODAY));
        assertDoesNotThrow(() -> ContractStatusWorkflow.ensureCanTerminate(contract, TODAY));
    }

    @Test
    void serviceAreaAndContactActionsAreIdempotencySafeByRejectingRepeatedTransitions() {
        assertDoesNotThrow(() -> ServiceAreaStatusWorkflow.ensureCanActivate(ServiceAreaStatus.INACTIVE));
        assertThrows(ApiException.class, () -> ServiceAreaStatusWorkflow.ensureCanActivate(ServiceAreaStatus.ACTIVE));
        assertThrows(ApiException.class, () -> ServiceAreaStatusWorkflow.ensureCanDeactivate(ServiceAreaStatus.INACTIVE));

        assertDoesNotThrow(() -> OrganizationContactStatusWorkflow.ensureCanActivate(OrganizationContactStatus.INACTIVE));
        assertDoesNotThrow(() -> OrganizationContactStatusWorkflow.ensureCanBePrimary(OrganizationContactStatus.ACTIVE));
        assertThrows(ApiException.class, () -> OrganizationContactStatusWorkflow.ensureCanBePrimary(OrganizationContactStatus.INACTIVE));
        assertThrows(ApiException.class, () -> OrganizationContactStatusWorkflow.ensureCanActivate(OrganizationContactStatus.ACTIVE));
        assertThrows(ApiException.class, () -> OrganizationContactStatusWorkflow.ensureCanDeactivate(OrganizationContactStatus.INACTIVE));
    }
}
