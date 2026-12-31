package com.transportplatform.tms.features.report.application;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
public class ReportAccessService {

    private final CurrentAuthenticatedUserService currentAuthenticatedUserService;
    private final com.transportplatform.tms.features.saas.application.TenantModulePolicy modules;
    private final com.transportplatform.tms.features.settings.application.TenantServiceConfigurationService
            serviceConfiguration;

    public ReportAccessService(CurrentAuthenticatedUserService currentAuthenticatedUserService,
            com.transportplatform.tms.features.saas.application.TenantModulePolicy modules,
            com.transportplatform.tms.features.settings.application.TenantServiceConfigurationService serviceConfiguration) {
        this.currentAuthenticatedUserService = currentAuthenticatedUserService;
        this.modules = modules;
        this.serviceConfiguration = serviceConfiguration;
    }

    public AuthenticatedUser requireCompanyAdmin() {
        AuthenticatedUser user = currentAuthenticatedUserService.requireCurrentUser();
        if (!hasPermission(user, TransportPermission.REPORT_VIEW)
                || user.tenantId() == null || user.tenantId().isBlank()) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "Report access is not available to the current account.");
        }
        modules.requireEnabled(user.tenantId(), "REPORTS");
        return user;
    }
    public boolean canAccess(AuthenticatedUser user, com.transportplatform.tms.features.report.domain.ReportType type) {
        TransportPermission dataPermission = switch (type) {
            case DRIVER -> TransportPermission.DRIVER_VIEW;
            case VEHICLE -> TransportPermission.VEHICLE_VIEW;
            case RIDER -> TransportPermission.RIDER_VIEW;
            case RIDE -> TransportPermission.RIDE_VIEW;
            case ROUTE -> TransportPermission.ROUTE_VIEW;
            case INVOICE -> TransportPermission.INVOICE_VIEW;
            case PAYMENT -> TransportPermission.PAYMENT_VIEW;
            case COMPLIANCE -> TransportPermission.COMPLIANCE_VIEW;
            case INCIDENT -> TransportPermission.INCIDENT_VIEW;
        };
        return hasPermission(user, TransportPermission.REPORT_VIEW)
                && hasPermission(user, dataPermission)
                && user.tenantId() != null
                && !user.tenantId().isBlank()
                && serviceConfiguration.isReportEnabled(user.tenantId(), type);
    }
    public void requireExportPermission() {
        var user = currentAuthenticatedUserService.requireCurrentUser();
        if (!hasPermission(user, TransportPermission.REPORT_EXPORT)) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "Report export permission is required.");
        }
    }
    private boolean hasPermission(AuthenticatedUser user, TransportPermission permission) {
        String authority = "PERMISSION_" + permission.name();
        return user.getAuthorities().stream().anyMatch(granted -> granted.getAuthority().equals(authority));
    }
    public AuthenticatedUser requireReport(com.transportplatform.tms.features.report.domain.ReportType type) {
        var user = currentAuthenticatedUserService.requireCurrentUser();
        if (user.tenantId() == null || user.tenantId().isBlank() || !canAccess(user, type))
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, "Your account cannot access this report.");
        modules.requireEnabled(user.tenantId(), "REPORTS");
        return user;
    }
    public AuthenticatedUser requireReportUser() {
        var user = currentAuthenticatedUserService.requireCurrentUser();
        if (user.tenantId() == null || user.tenantId().isBlank()
                || java.util.Arrays.stream(com.transportplatform.tms.features.report.domain.ReportType.values())
                        .noneMatch(t -> canAccess(user, t)))
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, "Your account cannot access reports.");
        modules.requireEnabled(user.tenantId(), "REPORTS");
        return user;
    }
    public void requireModule(String tenantId, String module) { modules.requireEnabled(tenantId, module); }
}
