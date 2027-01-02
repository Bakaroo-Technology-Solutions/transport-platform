package com.transportplatform.tms.features.companydashboard.application;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.auth.domain.AppUserRepository;
import com.transportplatform.tms.features.auth.domain.UserStatus;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import com.transportplatform.tms.features.billing.api.response.ReceivablesSummaryResponse;
import com.transportplatform.tms.features.billing.application.InvoiceService;
import com.transportplatform.tms.features.billing.application.ReceivablesService;
import com.transportplatform.tms.features.billing.domain.InvoiceAgingBucket;
import com.transportplatform.tms.features.compliance.api.response.ComplianceDashboardSummaryResponse;
import com.transportplatform.tms.features.compliance.application.ComplianceService;
import com.transportplatform.tms.features.driver.application.DriverComplianceSummaryService;
import com.transportplatform.tms.features.driver.domain.DriverRepository;
import com.transportplatform.tms.features.driver.domain.DriverStatus;
import com.transportplatform.tms.features.incident.application.IncidentService;
import com.transportplatform.tms.features.organization.domain.ContractRepository;
import com.transportplatform.tms.features.organization.domain.ContractStatus;
import com.transportplatform.tms.features.organization.domain.OrganizationRepository;
import com.transportplatform.tms.features.organization.domain.OrganizationStatus;
import com.transportplatform.tms.features.report.application.ReportService;
import com.transportplatform.tms.features.organization.domain.ServiceAreaRepository;
import com.transportplatform.tms.features.organization.domain.ServiceAreaStatus;
import com.transportplatform.tms.features.route.domain.RouteRepository;
import com.transportplatform.tms.features.route.domain.RouteStatus;
import com.transportplatform.tms.features.ride.domain.RecurringRideScheduleRepository;
import com.transportplatform.tms.features.ride.domain.RideStatus;
import com.transportplatform.tms.features.ride.domain.RideRecurrenceStatus;
import com.transportplatform.tms.features.ride.domain.RideRepository;
import com.transportplatform.tms.features.rider.domain.RiderRepository;
import com.transportplatform.tms.features.notification.application.NotificationService;
import com.transportplatform.tms.features.rider.domain.RiderStatus;
import com.transportplatform.tms.features.settings.application.CompanySettingsService;
import com.transportplatform.tms.features.vehicle.application.VehicleComplianceSummaryService;
import com.transportplatform.tms.features.vehicle.domain.Vehicle;
import com.transportplatform.tms.features.vehicle.domain.VehicleRepository;
import com.transportplatform.tms.features.vehicle.domain.VehicleStatus;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CompanyDashboardService {

        private final AppUserRepository appUserRepository;
        private final CurrentAuthenticatedUserService currentAuthenticatedUserService;
        private final AuditLogService auditLogService;
        private final RiderRepository riderRepository;
        private final com.transportplatform.tms.features.rider.domain.GuardianRepository guardianRepository;
        private final OrganizationRepository organizationRepository;
        private final ContractRepository contractRepository;
        private final ServiceAreaRepository serviceAreaRepository;
        private final DriverRepository driverRepository;
        private final DriverComplianceSummaryService driverComplianceSummaryService;
        private final VehicleRepository vehicleRepository;
        private final VehicleComplianceSummaryService vehicleComplianceSummaryService;
        private final RideRepository rideRepository;
        private final RouteRepository routeRepository;
        private final RecurringRideScheduleRepository recurringRideScheduleRepository;
        private final InvoiceService invoiceService;
        private final ReceivablesService receivablesService;
        private final NotificationService notificationService;
        private final ComplianceService complianceService;
        private final IncidentService incidentService;
        private final ReportService reportService;
        private final CompanySettingsService companySettingsService;

        public CompanyDashboardService(AppUserRepository appUserRepository,
                        CurrentAuthenticatedUserService currentAuthenticatedUserService,
                        AuditLogService auditLogService,
                        RiderRepository riderRepository,
                        com.transportplatform.tms.features.rider.domain.GuardianRepository guardianRepository,
                        OrganizationRepository organizationRepository,
                        ContractRepository contractRepository,
                        ServiceAreaRepository serviceAreaRepository,
                        DriverRepository driverRepository,
                        DriverComplianceSummaryService driverComplianceSummaryService,
                        VehicleRepository vehicleRepository,
                        VehicleComplianceSummaryService vehicleComplianceSummaryService,
                        RideRepository rideRepository,
                        RouteRepository routeRepository,
                        RecurringRideScheduleRepository recurringRideScheduleRepository,
                        InvoiceService invoiceService,
                        ReceivablesService receivablesService,
                        NotificationService notificationService,
                        ComplianceService complianceService,
                        IncidentService incidentService,
                        ReportService reportService,
                        CompanySettingsService companySettingsService) {
                this.appUserRepository = appUserRepository;
                this.currentAuthenticatedUserService = currentAuthenticatedUserService;
                this.auditLogService = auditLogService;
                this.riderRepository = riderRepository;
                this.guardianRepository = guardianRepository;
                this.organizationRepository = organizationRepository;
                this.contractRepository = contractRepository;
                this.serviceAreaRepository = serviceAreaRepository;
                this.driverRepository = driverRepository;
                this.driverComplianceSummaryService = driverComplianceSummaryService;
                this.vehicleRepository = vehicleRepository;
                this.vehicleComplianceSummaryService = vehicleComplianceSummaryService;
                this.rideRepository = rideRepository;
                this.routeRepository = routeRepository;
                this.recurringRideScheduleRepository = recurringRideScheduleRepository;
                this.invoiceService = invoiceService;
                this.receivablesService = receivablesService;
                this.notificationService = notificationService;
                this.complianceService = complianceService;
                this.incidentService = incidentService;
                this.reportService = reportService;
                this.companySettingsService = companySettingsService;
        }

        @Transactional
        public CompanyDashboardSummaryResponse getSummary() {
                AuthenticatedUser currentUser = currentAuthenticatedUserService
                                .requirePermission(TransportPermission.DASHBOARD_VIEW);
                if (currentUser.tenantId() == null || currentUser.tenantId().isBlank()) {
                        throw new ApiException(
                                        ErrorCode.FORBIDDEN,
                                        HttpStatus.FORBIDDEN,
                                        "A company administrator account is required to access the company dashboard.");
                }

                String tenantId = currentUser.tenantId();
                LocalDate today = LocalDate.now();
                List<com.transportplatform.tms.features.driver.domain.Driver> drivers = driverRepository
                                .findAllByTenantId(tenantId);
                List<Vehicle> vehicles = vehicleRepository.findAllByTenantId(tenantId);
                long assignedRides = rideRepository.countByTenantIdAndStatusIn(tenantId,
                                EnumSet.of(RideStatus.ASSIGNED));
                long ridesInProgress = rideRepository.countByTenantIdAndStatusIn(
                                tenantId,
                                EnumSet.of(RideStatus.DRIVER_EN_ROUTE, RideStatus.ARRIVED, RideStatus.PICKED_UP,
                                                RideStatus.DROPPED_OFF));
                ReceivablesSummaryResponse receivablesSummary = receivablesService.getReceivablesSummary(tenantId);
                long rideExceptions = rideRepository.countByTenantIdAndStatusIn(
                                tenantId,
                                EnumSet.of(RideStatus.RIDER_NO_SHOW, RideStatus.MISSED, RideStatus.FAILED));
                long unreadNotifications = currentUser.id() == null ? 0
                                : notificationService.countUnreadNotifications(tenantId, currentUser.id());
                ComplianceDashboardSummaryResponse complianceSummary = complianceService.getCompanyComplianceSummary();
                long openIncidents = incidentService.countOpenIncidents(tenantId);
                long criticalIncidents = incidentService.countCriticalOpenIncidents(tenantId);
                long resolvedIncidents = incidentService.countResolvedIncidents(tenantId);
                long availableReportsCount = reportService.getAvailableReportCount();
                int settingsProfileCompletenessPercent = companySettingsService.calculateProfileCompleteness(tenantId);
                return new CompanyDashboardSummaryResponse(
                                appUserRepository.countByTenantId(tenantId),
                                appUserRepository.countByTenantIdAndStatus(tenantId, UserStatus.ACTIVE),
                                appUserRepository.countByTenantIdAndStatus(tenantId, UserStatus.SUSPENDED),
                                appUserRepository.countByTenantIdAndStatus(tenantId, UserStatus.INVITED),
                                guardianRepository.countByTenantId(tenantId),
                                guardianRepository.countByTenantIdAndStatus(tenantId, com.transportplatform.tms.features.rider.domain.GuardianStatus.ACTIVE),
                                guardianRepository.countByTenantIdAndStatus(tenantId, com.transportplatform.tms.features.rider.domain.GuardianStatus.SUSPENDED),
                                riderRepository.countByTenantId(tenantId),
                                riderRepository.countByTenantIdAndStatus(tenantId, RiderStatus.ACTIVE),
                                riderRepository.countByTenantIdAndStatus(tenantId, RiderStatus.SUSPENDED),
                                riderRepository.countByTenantIdAndStatus(tenantId, RiderStatus.WAITLISTED),
                                riderRepository.countByTenantIdAndWheelchairRequiredTrue(tenantId),
                                riderRepository.countByTenantIdAndEscortRequiredTrue(tenantId),
                                organizationRepository.countByTenantId(tenantId),
                                organizationRepository.countByTenantIdAndStatus(tenantId, OrganizationStatus.ACTIVE),
                                organizationRepository.countByTenantIdAndStatus(tenantId, OrganizationStatus.SUSPENDED),
                                contractRepository.countByTenantId(tenantId),
                                contractRepository.countByTenantIdAndStatusAndEndDateGreaterThanEqual(tenantId,
                                                ContractStatus.ACTIVE,
                                                today)
                                                + contractRepository.countByTenantIdAndStatusAndEndDateIsNull(tenantId,
                                                                ContractStatus.ACTIVE),
                                contractRepository.countByTenantIdAndStatusInAndEndDateBetween(
                                                tenantId,
                                                List.of(ContractStatus.ACTIVE, ContractStatus.SUSPENDED),
                                                today,
                                                today.plusDays(30)),
                                serviceAreaRepository.countByTenantId(tenantId),
                                serviceAreaRepository.countByTenantIdAndStatus(tenantId, ServiceAreaStatus.ACTIVE),
                                drivers.size(),
                                driverRepository.countByTenantIdAndStatus(tenantId, DriverStatus.ACTIVE),
                                driverRepository.countByTenantIdAndStatus(tenantId, DriverStatus.SUSPENDED),
                                driverRepository.countByTenantIdAndStatus(tenantId, DriverStatus.APPLIED)
                                                + driverRepository.countByTenantIdAndStatus(tenantId,
                                                                DriverStatus.PENDING_REVIEW),
                                driverComplianceSummaryService.countDriversWithExpiredDocuments(tenantId, drivers),
                                driverComplianceSummaryService.countDriversWithMissingRequiredDocuments(tenantId,
                                                drivers),
                                vehicles.size(),
                                vehicleRepository.countByTenantIdAndStatus(tenantId, VehicleStatus.ACTIVE),
                                vehicleRepository.countByTenantIdAndStatus(tenantId, VehicleStatus.SUSPENDED),
                                vehicleRepository.countByTenantIdAndStatus(tenantId, VehicleStatus.MAINTENANCE),
                                vehicleRepository.countByTenantIdAndStatus(tenantId, VehicleStatus.OUT_OF_SERVICE),
                                vehicleComplianceSummaryService.countVehiclesWithExpiredDocuments(tenantId, vehicles),
                                vehicleComplianceSummaryService.countVehiclesWithMissingRequiredDocuments(tenantId,
                                                vehicles),
                                rideRepository.countByTenantId(tenantId),
                                rideRepository.countByTenantIdAndStatus(tenantId,
                                                com.transportplatform.tms.features.ride.domain.RideStatus.REQUESTED)
                                                + rideRepository.countByTenantIdAndStatus(tenantId,
                                                                com.transportplatform.tms.features.ride.domain.RideStatus.PENDING_REVIEW),
                                rideRepository.countByTenantIdAndStatus(tenantId,
                                                com.transportplatform.tms.features.ride.domain.RideStatus.SCHEDULED),
                                assignedRides,
                                ridesInProgress,
                                rideExceptions,
                                rideRepository.countByTenantIdAndStatus(tenantId,
                                                com.transportplatform.tms.features.ride.domain.RideStatus.CANCELLED),
                                rideRepository.countByTenantIdAndStatus(tenantId,
                                                com.transportplatform.tms.features.ride.domain.RideStatus.COMPLETED),
                                routeRepository.countByTenantIdAndStatusIn(tenantId, EnumSet.allOf(RouteStatus.class)),
                                routeRepository.countByTenantIdAndStatusIn(tenantId, EnumSet.of(RouteStatus.READY)),
                                routeRepository.countByTenantIdAndStatusIn(tenantId,
                                                EnumSet.of(RouteStatus.IN_PROGRESS)),
                                recurringRideScheduleRepository.countByTenantId(tenantId),
                                recurringRideScheduleRepository.countByTenantIdAndStatus(tenantId,
                                                RideRecurrenceStatus.ACTIVE),
                                invoiceService.countTotalInvoices(tenantId),
                                invoiceService.countDraftInvoices(tenantId),
                                invoiceService.countIssuedInvoices(tenantId),
                                invoiceService.countOverdueInvoices(tenantId),
                                invoiceService.countPaidInvoices(tenantId),
                                receivablesSummary.totalPaymentsRecorded(),
                                receivablesSummary.partiallyPaidInvoiceCount(),
                                invoiceService.calculateTotalBilledAmount(tenantId),
                                receivablesSummary.totalCollectedAmount(),
                                invoiceService.calculateOutstandingBalance(tenantId),
                                receivablesSummary.overdueAmount(),
                                findBucketAmount(receivablesSummary, InvoiceAgingBucket.CURRENT),
                                findBucketAmount(receivablesSummary, InvoiceAgingBucket.DAYS_1_TO_30),
                                findBucketAmount(receivablesSummary, InvoiceAgingBucket.DAYS_31_TO_60),
                                findBucketAmount(receivablesSummary, InvoiceAgingBucket.DAYS_61_TO_90),
                                findBucketAmount(receivablesSummary, InvoiceAgingBucket.DAYS_90_PLUS),
                                unreadNotifications,
                                complianceSummary.openComplianceIssues(),
                                complianceSummary.criticalComplianceIssues(),
                                complianceSummary.documentsExpiringSoon(),
                                openIncidents,
                                criticalIncidents,
                                resolvedIncidents,
                                availableReportsCount,
                                settingsProfileCompletenessPercent,
                                auditLogService.getRecentCompanyActivity(8));
        }

        private java.math.BigDecimal findBucketAmount(ReceivablesSummaryResponse receivablesSummary,
                        InvoiceAgingBucket bucket) {
                return receivablesSummary.agingBuckets().stream()
                                .filter(item -> item.bucket() == bucket)
                                .map(item -> item.amount())
                                .findFirst()
                                .orElse(java.math.BigDecimal.ZERO);
        }
}