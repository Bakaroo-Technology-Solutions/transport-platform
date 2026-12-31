package com.transportplatform.tms.features.compliance.application;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.compliance.domain.*;

import org.junit.jupiter.api.Test;

import java.time.Clock;

class ComplianceServiceTest {
    @Test
    void criticalComplianceIssuesCannotBeDismissedEvenByAnAuthorizedAdministrator() {
        var repository = mock(ComplianceIssueRepository.class);
        var access = mock(ComplianceAccessService.class);
        var service =
                new ComplianceService(
                        repository,
                        access,
                        mock(ComplianceIssueSyncService.class),
                        mock(ComplianceIssueMapper.class),
                        mock(AuditLogService.class),
                        Clock.systemUTC(),
                        mock(com.transportplatform.tms.features.role.application.TransactionalStaffAuthorizationService.class));
        var issue = new ComplianceIssue();
        issue.setSeverity(ComplianceIssueSeverity.CRITICAL);
        issue.setIssueStatus(ComplianceIssueStatus.OPEN);
        when(access.findCompanyIssue(1L)).thenReturn(issue);
        assertThatThrownBy(() -> service.dismissCompanyIssue(1L))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("cannot be dismissed");
        verifyNoInteractions(repository);
    }

    @Test
    void revokedPermissionDeniesComplianceDecisionBeforeIssueLookup() {
        var repository = mock(ComplianceIssueRepository.class);
        var access = mock(ComplianceAccessService.class);
        var authorization = mock(com.transportplatform.tms.features.role.application.TransactionalStaffAuthorizationService.class);
        var service = new ComplianceService(repository, access, mock(ComplianceIssueSyncService.class),
                mock(ComplianceIssueMapper.class), mock(AuditLogService.class), Clock.systemUTC(), authorization);
        doThrow(new ApiException(com.transportplatform.tms.common.exception.ErrorCode.FORBIDDEN,
                org.springframework.http.HttpStatus.FORBIDDEN, "Current permission is required."))
                .when(authorization).requirePermission(com.transportplatform.tms.features.role.domain.TransportPermission.COMPLIANCE_CLOSE);

        assertThatThrownBy(() -> service.resolveCompanyIssue(1L))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("Current permission is required");

        verifyNoInteractions(access, repository);
    }
}
