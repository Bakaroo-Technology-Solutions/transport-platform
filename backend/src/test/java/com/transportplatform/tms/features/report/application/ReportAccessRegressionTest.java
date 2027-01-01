package com.transportplatform.tms.features.report.application;
import com.transportplatform.tms.common.security.*;
import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.features.report.domain.ReportType;
import com.transportplatform.tms.features.saas.application.TenantModulePolicy;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;
class ReportAccessRegressionTest {
    @Test void billingAndComplianceAreLimitedToTheirOwnReportCategories() {
        var current=mock(CurrentAuthenticatedUserService.class);
        var configuration=mock(com.transportplatform.tms.features.settings.application.TenantServiceConfigurationService.class);
        when(configuration.isReportEnabled(anyString(), any())).thenReturn(true);
        var access=new ReportAccessService(current,mock(TenantModulePolicy.class),configuration);
        when(current.requireCurrentUser()).thenReturn(user(TransportPermission.REPORT_VIEW,
                TransportPermission.INVOICE_VIEW,TransportPermission.PAYMENT_VIEW));
        assertEquals("tenant-a",access.requireReport(ReportType.INVOICE).tenantId());
        access.requireReport(ReportType.PAYMENT);
        assertThrows(ApiException.class,()->access.requireReport(ReportType.RIDER));
        assertThrows(ApiException.class,()->access.requireReport(ReportType.COMPLIANCE));
        when(current.requireCurrentUser()).thenReturn(user(TransportPermission.REPORT_VIEW,
                TransportPermission.COMPLIANCE_VIEW,TransportPermission.INCIDENT_VIEW));
        access.requireReport(ReportType.COMPLIANCE);access.requireReport(ReportType.INCIDENT);
        assertThrows(ApiException.class,()->access.requireReport(ReportType.INVOICE));
    }
    @Test void tenantReportPreferencesRestrictOtherwiseAuthorizedReportRoles() {
        var current=mock(CurrentAuthenticatedUserService.class);
        var configuration=mock(com.transportplatform.tms.features.settings.application.TenantServiceConfigurationService.class);
        when(configuration.isReportEnabled(anyString(), any())).thenReturn(true);
        when(configuration.isReportEnabled("tenant-a", ReportType.PAYMENT)).thenReturn(false);
        var access=new ReportAccessService(current,mock(TenantModulePolicy.class),configuration);
        when(current.requireCurrentUser()).thenReturn(user(TransportPermission.REPORT_VIEW,
                TransportPermission.PAYMENT_VIEW));
        assertThrows(ApiException.class,()->access.requireReport(ReportType.PAYMENT));
        assertEquals(false,access.canAccess(user(TransportPermission.REPORT_VIEW,
                TransportPermission.PAYMENT_VIEW), ReportType.PAYMENT));
    }
    private AuthenticatedUser user(TransportPermission... permissions) {
        var authorities=java.util.Arrays.stream(permissions)
                .map(permission->new SimpleGrantedAuthority("PERMISSION_"+permission.name())).toList();
        return new AuthenticatedUser(1L,"tenant-a","a@example.test","A","User","",true,true,false,authorities);
    }
}
