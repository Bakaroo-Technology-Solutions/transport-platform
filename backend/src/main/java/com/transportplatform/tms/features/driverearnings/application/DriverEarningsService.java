package com.transportplatform.tms.features.driverearnings.application;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.audit.application.AuditLogCommand;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import com.transportplatform.tms.features.role.application.TransactionalStaffAuthorizationService;
import com.transportplatform.tms.features.billing.domain.ChargeSourceType;
import com.transportplatform.tms.features.billing.domain.Invoice;
import com.transportplatform.tms.features.billing.domain.InvoiceLineItem;
import com.transportplatform.tms.features.billing.domain.InvoiceLineItemRepository;
import com.transportplatform.tms.features.billing.domain.InvoiceStatus;
import com.transportplatform.tms.features.driver.domain.Driver;
import com.transportplatform.tms.features.driver.domain.DriverRepository;
import com.transportplatform.tms.features.driverearnings.api.request.DriverEarningsAdjustmentRequest;
import com.transportplatform.tms.features.driverearnings.api.request.DriverEarningsRateRequest;
import com.transportplatform.tms.features.driverearnings.api.request.DriverEarningsReviewRequest;
import com.transportplatform.tms.features.driverearnings.api.response.DriverEarningsEntryResponse;
import com.transportplatform.tms.features.driverearnings.api.response.DriverEarningsSummaryResponse;
import com.transportplatform.tms.features.driverearnings.domain.DriverEarningsEntryType;
import com.transportplatform.tms.features.driverearnings.domain.DriverEarningsLedger;
import com.transportplatform.tms.features.driverearnings.domain.DriverEarningsLedgerRepository;
import com.transportplatform.tms.features.driverearnings.domain.DriverEarningsStatus;
import com.transportplatform.tms.features.driverportal.application.DriverPortalAccessService;
import com.transportplatform.tms.features.ride.domain.Ride;
import com.transportplatform.tms.features.ride.domain.RideRepository;
import com.transportplatform.tms.features.settings.domain.TenantSettings;
import com.transportplatform.tms.features.settings.domain.TenantSettingsRepository;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class DriverEarningsService {
    @org.springframework.beans.factory.annotation.Autowired
    private org.springframework.jdbc.core.JdbcTemplate db;
    @org.springframework.beans.factory.annotation.Autowired
    private com.transportplatform.tms.common.concurrency.WorkflowLockService financialLocks;
    @org.springframework.beans.factory.annotation.Autowired private com.transportplatform.tms.features.billing.application.FinancialRequestService requests;

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public DriverEarningsEntryResponse recalculate(Long id) {
        String tenant = requireAdminTenantForWrite(TransportPermission.DRIVER_EARNINGS_RECALCULATE);
        financialLocks.lock(tenant, "FINANCE", 0);
        var entry = findEntryForTenant(id, tenant);
        if (entry.getEntryType() != DriverEarningsEntryType.EARNED)
            throw invalidState("Only ride earnings have an invoice basis.");
        reconcileRide(tenant, entry.getRideId());
        return map(entry, true);
    }

    private final com.transportplatform.tms.features.tripevidence.application.TripEvidenceService
            evidence;

    private final DriverEarningsLedgerRepository ledger;
    private final InvoiceLineItemRepository invoiceLineItems;
    private final TenantSettingsRepository settings;
    private final DriverPortalAccessService driverAccess;
    private final CurrentAuthenticatedUserService currentUser;
    private final DriverRepository drivers;
    private final RideRepository rides;
    private final AuditLogService audit;
    private final TransactionalStaffAuthorizationService transactionalAuthorization;

    public DriverEarningsService(
            DriverEarningsLedgerRepository ledger,
            InvoiceLineItemRepository invoiceLineItems,
            TenantSettingsRepository settings,
            DriverPortalAccessService driverAccess,
            CurrentAuthenticatedUserService currentUser,
            DriverRepository drivers,
            RideRepository rides,
            AuditLogService audit,
            TransactionalStaffAuthorizationService transactionalAuthorization,
            com.transportplatform.tms.features.tripevidence.application.TripEvidenceService
                    evidence) {
        this.evidence = evidence;
        this.ledger = ledger;
        this.invoiceLineItems = invoiceLineItems;
        this.settings = settings;
        this.driverAccess = driverAccess;
        this.currentUser = currentUser;
        this.drivers = drivers;
        this.rides = rides;
        this.audit = audit;
        this.transactionalAuthorization = transactionalAuthorization;
    }

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public void createForCompletedRide(Ride ride) {
        financialLocks.lock(ride.getTenantId(), "FINANCE", 0);
        evidence.requireBillable(ride);
        if (ride.getDriverId() == null
                || ledger.existsByRideIdAndEntryType(
                        ride.getId(), DriverEarningsEntryType.EARNED)) {
            return;
        }

        TenantSettings tenantSettings = settings.findById(ride.getTenantId()).orElse(null);
        DriverEarningsLedger entry = new DriverEarningsLedger();
        entry.setTenantId(ride.getTenantId());
        entry.setDriverId(ride.getDriverId());
        entry.setRideId(ride.getId());
        entry.setEntryType(DriverEarningsEntryType.EARNED);
        entry.setCurrency(tenantSettings == null ? "USD" : tenantSettings.getCurrency());
        entry.setEarningsRate(
                tenantSettings == null ? null : tenantSettings.getDriverEarningsRate());
        applyBillableRideAmount(entry, findBillableRideAmount(ride.getTenantId(), ride.getId()));

        if (entry.getEarningsRate() == null || entry.getBillableAmount() == null) {
            entry.setStatus(DriverEarningsStatus.PENDING_CALCULATION);
            entry.setReason(
                    calculationPendingReason(entry.getEarningsRate(), entry.getBillableAmount()));
        } else {
            calculateForReview(entry);
        }

        ledger.save(entry);
        record(
                entry,
                "EARNINGS_CREATED",
                "Driver earnings record created for a completed ride.",
                null);
    }

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public void calculatePendingForIssuedRide(String tenantId, Long rideId) {
        reconcileRide(tenantId, rideId);
    }

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public void reconcileRide(String tenantId, Long rideId) {
        financialLocks.lock(tenantId, "FINANCE", 0);
        var basis = findBillableRideAmount(tenantId, rideId);
        var tenantSettings = settings.findById(tenantId).orElse(null);
        for (var entry :
                ledger.findAllByTenantIdAndRideIdAndEntryType(
                        tenantId, rideId, DriverEarningsEntryType.EARNED)) {
            if (basis.isPresent()
                    && entry.getStatus() == DriverEarningsStatus.APPROVED
                    && java.util.Objects.equals(entry.getSourceInvoiceId(), basis.get().invoiceId())
                    && entry.getBillableAmount() != null
                    && entry.getBillableAmount().compareTo(basis.get().amount()) == 0
                    && java.util.Objects.equals(entry.getCurrency(), basis.get().currency()))
                continue;
            Object before = snapshot(entry);
            // Approved historical rates are not retroactively repriced; a changed invoice removes
            // approval.
            if (entry.getStatus() != DriverEarningsStatus.APPROVED && tenantSettings != null)
                entry.setEarningsRate(tenantSettings.getDriverEarningsRate());
            entry.setSourceInvoiceId(null);
            entry.setBillableAmount(null);
            applyBillableRideAmount(entry, basis);
            if (entry.getBillableAmount() == null || entry.getEarningsRate() == null) {
                entry.setAmount(null);
                entry.setStatus(DriverEarningsStatus.PENDING_CALCULATION);
                entry.setReason(
                        "Invoice basis changed or was voided; recalculation and review are"
                            + " required.");
            } else calculateForReview(entry);
            ledger.save(entry);
            record(
                    entry,
                    "EARNINGS_BASIS_CHANGED",
                    "Invoice correction invalidated the previous earnings review.",
                    before);
        }
    }

    @Transactional(readOnly = true)
    public DriverEarningsSummaryResponse myEarnings() {
        Driver driver = driverAccess.resolveCurrentDriver();
        List<DriverEarningsLedger> entries =
                ledger.findAllByTenantIdAndDriverIdOrderByCreatedAtDesc(
                        driver.getTenantId(), driver.getId());
        return summary(entries, driver.getTenantId());
    }

    @Transactional(readOnly = true)
    public List<DriverEarningsEntryResponse> listAdmin() {
        String tenantId = requireAdminTenant(TransportPermission.DRIVER_EARNINGS_VIEW);
        return ledger.findAllByTenantIdOrderByCreatedAtDesc(tenantId).stream()
                .map(entry -> map(entry, true))
                .toList();
    }

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public BigDecimal updateRate(DriverEarningsRateRequest request) {
        String tenantId = requireAdminTenantForWrite(TransportPermission.DRIVER_EARNINGS_RATE_UPDATE);
        financialLocks.lock(tenantId, "FINANCE", 0);
        TenantSettings tenantSettings =
                settings.findById(tenantId)
                        .orElseThrow(
                                () ->
                                        new ApiException(
                                                ErrorCode.RESOURCE_NOT_FOUND,
                                                HttpStatus.NOT_FOUND,
                                                "Tenant settings were not found."));
        tenantSettings.setDriverEarningsRate(request.rate().setScale(2, RoundingMode.HALF_UP));
        settings.save(tenantSettings);
        audit.record(
                new AuditLogCommand(
                        null,
                        tenantId,
                        "DRIVER_EARNINGS",
                        "RATE_UPDATED",
                        "TENANT_SETTINGS",
                        tenantId,
                        "Driver earnings rate updated.",
                        null,
                        Map.of("rate", tenantSettings.getDriverEarningsRate())));
        recalculatePendingForTenant(tenantId, tenantSettings);
        return tenantSettings.getDriverEarningsRate();
    }

    @Transactional(readOnly = true)
    public BigDecimal getRate() {
        return settings.findById(requireAdminTenant(TransportPermission.DRIVER_EARNINGS_VIEW))
                .map(TenantSettings::getDriverEarningsRate)
                .orElse(null);
    }

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public DriverEarningsEntryResponse updateEntry(
            Long entryId, DriverEarningsReviewRequest request) {
        String tenantId = requireAdminTenantForWrite(TransportPermission.DRIVER_EARNINGS_ADJUST);
        financialLocks.lock(tenantId, "FINANCE", 0);
        DriverEarningsLedger entry = findEntryForTenant(entryId, tenantId);
        if (entry.getStatus() == DriverEarningsStatus.APPROVED) {
            throw invalidState(
                    "Approved earnings cannot be edited. Add a ledger adjustment to correct the"
                        + " amount.");
        }

        Object oldSnapshot = snapshot(entry);
        entry.setAmount(request.amount().setScale(2, RoundingMode.HALF_UP));
        entry.setReason(request.reason().trim());
        entry.setStatus(DriverEarningsStatus.PENDING_REVIEW);
        DriverEarningsLedger saved = ledger.save(entry);
        record(
                saved,
                "EARNINGS_UPDATED",
                "Driver earnings record updated for review.",
                oldSnapshot);
        return map(saved, true);
    }

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public DriverEarningsEntryResponse approve(Long entryId) {
        String tenantId = requireAdminTenantForWrite(TransportPermission.DRIVER_EARNINGS_APPROVE);
        financialLocks.lock(tenantId, "FINANCE", 0);
        DriverEarningsLedger entry = findEntryForTenant(entryId, tenantId);
        if (entry.getStatus() != DriverEarningsStatus.PENDING_REVIEW || entry.getAmount() == null) {
            throw invalidState("Only calculated earnings awaiting review can be approved.");
        }

        if (entry.getEntryType() == DriverEarningsEntryType.EARNED) {
            var basis = findBillableRideAmount(tenantId, entry.getRideId());
            if (basis.isEmpty()
                    || !java.util.Objects.equals(
                            entry.getSourceInvoiceId(), basis.get().invoiceId())
                    || entry.getBillableAmount() == null
                    || entry.getBillableAmount().compareTo(basis.get().amount()) != 0)
                throw invalidState(
                        "The invoice basis changed. Recalculate and review the earnings before"
                            + " approval.");
        }
        if (entry.getRideId() != null)
            evidence.requireBillable(
                    rides.findByIdAndTenantId(entry.getRideId(), tenantId)
                            .orElseThrow(() -> invalidState("Ride no longer exists.")));
        Object oldSnapshot = snapshot(entry);
        entry.setStatus(DriverEarningsStatus.APPROVED);
        DriverEarningsLedger saved = ledger.save(entry);
        db.update(
                "UPDATE earnings_legacy_reviews SET resolved_at=UTC_TIMESTAMP(6) WHERE ledger_id=?"
                    + " AND resolved_at IS NULL",
                saved.getId());
        record(
                saved,
                "EARNINGS_APPROVED",
                "Driver earnings approved by the tenant administrator.",
                oldSnapshot);
        return map(saved, true);
    }

    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public DriverEarningsEntryResponse adjust(DriverEarningsAdjustmentRequest request, String key) {
        String tenant = requireAdminTenantForWrite(TransportPermission.DRIVER_EARNINGS_ADJUST);
        long id = requests.execute(tenant, key, "EARNINGS_ADJUSTMENT", request, () -> createAdjustment(request, tenant).id());
        return map(findEntryForTenant(id, tenant), true);
    }

    private DriverEarningsEntryResponse createAdjustment(DriverEarningsAdjustmentRequest request, String tenantId) {
        financialLocks.lock(tenantId, "FINANCE", 0);
        if (request.amount().setScale(2, RoundingMode.HALF_UP).signum() == 0) {
            throw new ApiException(
                    ErrorCode.VALIDATION_FAILED,
                    HttpStatus.BAD_REQUEST,
                    "Adjustment amount cannot be zero.");
        }
        drivers.findByIdAndTenantId(request.driverId(), tenantId)
                .orElseThrow(
                        () ->
                                new ApiException(
                                        ErrorCode.RESOURCE_NOT_FOUND,
                                        HttpStatus.NOT_FOUND,
                                        "Driver was not found."));

        DriverEarningsLedger entry = new DriverEarningsLedger();
        entry.setTenantId(tenantId);
        entry.setDriverId(request.driverId());
        entry.setEntryType(DriverEarningsEntryType.ADJUSTMENT);
        entry.setStatus(DriverEarningsStatus.APPROVED);
        entry.setAmount(request.amount().setScale(2, RoundingMode.HALF_UP));
        entry.setCurrency(
                settings.findById(tenantId).map(TenantSettings::getCurrency).orElse("USD"));
        entry.setReason(request.reason().trim());
        DriverEarningsLedger saved = ledger.save(entry);
        record(saved, "ADJUSTMENT_CREATED", "Driver earnings adjustment created.", null);
        return map(saved, true);
    }

    private void recalculatePendingForTenant(String tenantId, TenantSettings tenantSettings) {
        for (var entry :
                ledger.findAllByTenantIdAndEntryType(tenantId, DriverEarningsEntryType.EARNED)) {
            if (entry.getStatus() == DriverEarningsStatus.APPROVED) continue;
            reconcileRide(tenantId, entry.getRideId());
        }
    }

    private Optional<BillableRideAmount> findBillableRideAmount(String tenantId, Long rideId) {
        if (rideId == null) {
            return Optional.empty();
        }
        var allocations = db.queryForList("SELECT a.amount,i.id AS invoice_id,i.currency FROM invoice_ride_allocations a JOIN invoices i ON i.tenant_id=a.tenant_id AND i.id=a.invoice_id WHERE a.tenant_id=? AND a.ride_id=? AND a.claim_active=TRUE AND i.status NOT IN ('DRAFT','VOID') ORDER BY a.id DESC", tenantId, rideId);
        if (!allocations.isEmpty()) {
            var row=allocations.getFirst();
            return Optional.of(new BillableRideAmount((BigDecimal)row.get("amount"),(String)row.get("currency"),((Number)row.get("invoice_id")).longValue()));
        }
        List<InvoiceLineItem> rideLineItems =
                invoiceLineItems
                        .findAllByTenantIdAndChargeSourceTypeAndSourceReferenceIdOrderByIdDesc(
                                tenantId, ChargeSourceType.RIDE, rideId);
        Optional<InvoiceLineItem> latestIssuedItem =
                rideLineItems.stream()
                        .filter(item -> isIssued(item.getInvoice().getStatus()))
                        .findFirst();
        if (latestIssuedItem.isEmpty()) {
            return Optional.empty();
        }

        Invoice invoice = latestIssuedItem.get().getInvoice();
        BigDecimal amount =
                rideLineItems.stream()
                        .filter(item -> item.getInvoice().getId().equals(invoice.getId()))
                        .map(InvoiceLineItem::getLineAmount)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);
        return Optional.of(new BillableRideAmount(amount, invoice.getCurrency(), invoice.getId()));
    }

    private boolean isIssued(InvoiceStatus status) {
        return status != InvoiceStatus.DRAFT && status != InvoiceStatus.VOID;
    }

    private void applyBillableRideAmount(
            DriverEarningsLedger entry, Optional<BillableRideAmount> billableAmount) {
        billableAmount.ifPresent(
                value -> {
                    entry.setSourceInvoiceId(value.invoiceId());
                    entry.setBillableAmount(value.amount());
                    entry.setCurrency(value.currency());
                });
    }

    private void calculateForReview(DriverEarningsLedger entry) {
        entry.setAmount(
                entry.getBillableAmount()
                        .multiply(entry.getEarningsRate())
                        .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP));
        entry.setStatus(DriverEarningsStatus.PENDING_REVIEW);
        entry.setReason("Calculated from the issued ride charge; awaiting tenant admin review.");
    }

    private String calculationPendingReason(BigDecimal rate, BigDecimal billableAmount) {
        if (rate == null && billableAmount == null) {
            return "Awaiting a tenant earnings rate and an issued invoice line for this ride.";
        }
        if (rate == null) {
            return "Awaiting a tenant earnings rate.";
        }
        return "Awaiting an issued invoice line for this ride.";
    }

    private DriverEarningsSummaryResponse summary(
            List<DriverEarningsLedger> entries, String tenantId) {
        BigDecimal total =
                entries.stream()
                        .filter(entry -> entry.getStatus() == DriverEarningsStatus.APPROVED)
                        .map(DriverEarningsLedger::getAmount)
                        .filter(amount -> amount != null)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal pendingReviewTotal =
                entries.stream()
                        .filter(entry -> entry.getStatus() == DriverEarningsStatus.PENDING_REVIEW)
                        .map(DriverEarningsLedger::getAmount)
                        .filter(amount -> amount != null)
                        .reduce(BigDecimal.ZERO, BigDecimal::add);
        long pendingCalculationCount =
                entries.stream()
                        .filter(
                                entry ->
                                        entry.getStatus()
                                                == DriverEarningsStatus.PENDING_CALCULATION)
                        .count();
        String currency =
                settings.findById(tenantId)
                        .map(TenantSettings::getCurrency)
                        .orElseGet(
                                () ->
                                        entries.stream()
                                                .findFirst()
                                                .map(DriverEarningsLedger::getCurrency)
                                                .orElse("USD"));
        return new DriverEarningsSummaryResponse(
                total,
                BigDecimal.valueOf(pendingCalculationCount),
                pendingReviewTotal,
                currency,
                entries.stream().map(entry -> map(entry, false)).toList());
    }

    private DriverEarningsEntryResponse map(DriverEarningsLedger entry, boolean includeContext) {
        String driverName =
                includeContext
                        ? drivers.findByIdAndTenantId(entry.getDriverId(), entry.getTenantId())
                                .map(driver -> driver.getFirstName() + " " + driver.getLastName())
                                .orElse(null)
                        : null;
        String rideNumber =
                includeContext && entry.getRideId() != null
                        ? rides.findByIdAndTenantId(entry.getRideId(), entry.getTenantId())
                                .map(Ride::getRideNumber)
                                .orElse(null)
                        : null;
        return new DriverEarningsEntryResponse(
                entry.getId(),
                entry.getDriverId(),
                driverName,
                entry.getRideId(),
                rideNumber,
                entry.getEntryType().name(),
                entry.getStatus().name(),
                entry.getAmount(),
                entry.getCurrency(),
                entry.getBillableAmount(),
                entry.getEarningsRate(),
                entry.getReason(),
                entry.getCreatedAt());
    }

    private DriverEarningsLedger findEntryForTenant(Long entryId, String tenantId) {
        return ledger.findByIdAndTenantId(entryId, tenantId)
                .orElseThrow(
                        () ->
                                new ApiException(
                                        ErrorCode.RESOURCE_NOT_FOUND,
                                        HttpStatus.NOT_FOUND,
                                        "Driver earnings record was not found."));
    }

    private ApiException invalidState(String message) {
        return new ApiException(ErrorCode.INVALID_STATUS_TRANSITION, HttpStatus.CONFLICT, message);
    }

    private String requireAdminTenant(TransportPermission permission) {
        AuthenticatedUser user = currentUser.requireCurrentUser();
        if (user.tenantId() == null || user.getAuthorities().stream()
                .noneMatch(authority -> authority.getAuthority().equals("PERMISSION_" + permission.name()))) {
            throw new ApiException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "The required driver earnings permission is not assigned.");
        }
        return user.tenantId();
    }

    private String requireAdminTenantForWrite(TransportPermission permission) {
        AuthenticatedUser user = transactionalAuthorization.requirePermission(permission);
        if (user.tenantId() == null) {
            throw new ApiException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "A tenant-scoped account is required for driver earnings operations.");
        }
        return user.tenantId();
    }

    private Object snapshot(DriverEarningsLedger entry) {
        var values = new java.util.LinkedHashMap<String, Object>();
        values.put("id", entry.getId());
        values.put("driverId", entry.getDriverId());
        values.put("rideId", entry.getRideId());
        values.put("entryType", entry.getEntryType());
        values.put("status", entry.getStatus());
        values.put("sourceInvoiceId", entry.getSourceInvoiceId());
        values.put("billableAmount", entry.getBillableAmount());
        values.put("earningsRate", entry.getEarningsRate());
        values.put("amount", entry.getAmount());
        values.put("currency", entry.getCurrency());
        return values;
    }

    private void record(
            DriverEarningsLedger entry, String action, String summary, Object oldSnapshot) {
        audit.record(
                new AuditLogCommand(
                        null,
                        entry.getTenantId(),
                        "DRIVER_EARNINGS",
                        action,
                        "DRIVER_EARNINGS_LEDGER",
                        String.valueOf(entry.getId()),
                        summary,
                        oldSnapshot,
                        snapshot(entry)));
    }

    private record BillableRideAmount(BigDecimal amount, String currency, Long invoiceId) {}
}
