package com.transportplatform.tms.features.billing.application;

import com.transportplatform.tms.features.settings.application.TenantTimeService;
import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.response.PageResponse;
import com.transportplatform.tms.features.audit.application.AuditLogCommand;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.billing.api.request.PaymentPreviewRequest;
import com.transportplatform.tms.features.billing.api.request.PaymentUpsertRequest;
import com.transportplatform.tms.features.billing.api.request.PaymentVoidRequest;
import com.transportplatform.tms.features.billing.api.response.PaymentDetailResponse;
import com.transportplatform.tms.features.billing.api.response.PaymentPreviewResponse;
import com.transportplatform.tms.features.billing.api.response.PaymentSummaryResponse;
import com.transportplatform.tms.features.billing.domain.Invoice;
import com.transportplatform.tms.features.billing.domain.InvoiceStatus;
import com.transportplatform.tms.features.billing.domain.Payment;
import com.transportplatform.tms.features.billing.domain.PaymentCreationIdempotency;
import com.transportplatform.tms.features.billing.domain.PaymentMethod;
import com.transportplatform.tms.features.billing.domain.PaymentRepository;
import com.transportplatform.tms.features.billing.domain.PaymentStatus;
import com.transportplatform.tms.features.notification.application.NotificationEventService;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PaymentService {
    @org.springframework.beans.factory.annotation.Autowired private ReceivablesQueries queries;

    private final PaymentRepository paymentRepository;
    private final BillingAccessService billingAccessService;
    private final PaymentMapper paymentMapper;
    private final PaymentNumberGenerator paymentNumberGenerator;
    private final PaymentCreationIdempotencyService paymentCreationIdempotencyService;
    private final InvoiceFinancialService invoiceFinancialService;
    private final AuditLogService auditLogService;
    private final NotificationEventService notificationEventService;
    private final Clock clock;
    private final TenantTimeService tenantTime;

    public PaymentService(PaymentRepository paymentRepository,
            BillingAccessService billingAccessService,
            PaymentMapper paymentMapper,
            PaymentNumberGenerator paymentNumberGenerator,
            PaymentCreationIdempotencyService paymentCreationIdempotencyService,
            InvoiceFinancialService invoiceFinancialService,
            AuditLogService auditLogService,
            NotificationEventService notificationEventService,
            Clock clock,
            TenantTimeService tenantTime) {
        this.paymentRepository = paymentRepository;
        this.billingAccessService = billingAccessService;
        this.paymentMapper = paymentMapper;
        this.paymentNumberGenerator = paymentNumberGenerator;
        this.paymentCreationIdempotencyService = paymentCreationIdempotencyService;
        this.invoiceFinancialService = invoiceFinancialService;
        this.auditLogService = auditLogService;
        this.notificationEventService = notificationEventService;
        this.clock = clock;
        this.tenantTime = tenantTime;
    }

    @Transactional(readOnly = true)
    public PageResponse<PaymentSummaryResponse> searchCompanyPayments(String keyword,
            PaymentStatus status,
            PaymentMethod paymentMethod,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortBy,
            Sort.Direction sortDirection) {
        billingAccessService.requireCompanyTenantId(TransportPermission.PAYMENT_VIEW);
        String tenantId = billingAccessService.requireCompanyTenantId();
        LocalDate today = tenantTime.today(billingAccessService.requireCompanyTenantId());
        var pageable = PageRequest.of(page, size, Sort.by(sortDirection, resolveSortField(sortBy)));
        var result = paymentRepository.findAll(
                PaymentSpecifications.search(tenantId, keyword, status, paymentMethod, fromDate, toDate),
                pageable);
        return PageResponse.from(result.map(payment -> paymentMapper.toSummary(payment,
                InvoiceStatusWorkflow.resolveEffectiveStatus(payment.getInvoice(), today))));
    }

    @Transactional(readOnly = true)
    public PaymentDetailResponse getCompanyPayment(Long paymentId) {
        billingAccessService.requireCompanyTenantId(TransportPermission.PAYMENT_VIEW);
        Payment payment = billingAccessService.findPaymentForCompanyScope(paymentId);
        return paymentMapper.toDetail(payment,
                InvoiceStatusWorkflow.resolveEffectiveStatus(payment.getInvoice(), tenantTime.today(billingAccessService.requireCompanyTenantId())));
    }

    @Transactional(readOnly = true)
    public List<PaymentSummaryResponse> listCompanyInvoicePayments(Long invoiceId) {
        billingAccessService.requireCompanyTenantId(TransportPermission.PAYMENT_VIEW);
        Invoice invoice = billingAccessService.findInvoiceForCompanyScope(invoiceId);
        LocalDate today = tenantTime.today(billingAccessService.requireCompanyTenantId());
        return paymentRepository
                .findAllByInvoiceIdAndTenantIdOrderByPaymentDateDescCreatedAtDesc(invoice.getId(),
                        invoice.getTenantId())
                .stream()
                .map(payment -> paymentMapper.toSummary(payment,
                        InvoiceStatusWorkflow.resolveEffectiveStatus(payment.getInvoice(), today)))
                .toList();
    }

    @Transactional(readOnly = true)
    public PaymentPreviewResponse previewCompanyPayment(PaymentPreviewRequest request) {
        billingAccessService.requireCompanyTenantId(TransportPermission.PAYMENT_PREVIEW);
        Invoice invoice = billingAccessService.findInvoiceForCompanyScope(request.invoiceId());
        validateInvoiceAcceptsPayment(invoice, request.amount(), tenantTime.today(billingAccessService.requireCompanyTenantId()));
        BigDecimal resultingBalance = invoiceFinancialService.previewResultingBalance(invoice, request.amount());
        return new PaymentPreviewResponse(
                invoice.getId(),
                invoice.getInvoiceNumber(),
                invoice.getBillToNameSnapshot(),
                invoice.getBalanceDue(),
                request.amount().setScale(2, RoundingMode.HALF_UP),
                resultingBalance,
                invoiceFinancialService.previewResultingStatus(invoice, request.amount(), tenantTime.today(billingAccessService.requireCompanyTenantId())));
    }

    @Transactional
    public PaymentDetailResponse createCompanyPayment(PaymentUpsertRequest request, String idempotencyKey) {
        billingAccessService.requireCompanyTenantIdForWrite(TransportPermission.PAYMENT_RECORD);
        billingAccessService.lockFinancialWrites();
        if(request.paymentMethod()==com.transportplatform.tms.features.billing.domain.PaymentMethod.CREDIT_NOTE)throw validationFailure("Apply an issued credit note through the credit-note workflow.");
        String tenantId = billingAccessService.requireCompanyTenantId();
        PaymentCreationIdempotencyService.Claim claim = paymentCreationIdempotencyService.claim(idempotencyKey, request);
        PaymentCreationIdempotency idempotency = claim == null ? null : claim.record();
        if (claim != null && !claim.claimedByCaller()) {
            return getCompanyPayment(idempotency.getPaymentId());
        }
        Invoice invoice = billingAccessService.findInvoiceForCompanyScope(request.invoiceId());
        validateInvoiceAcceptsPayment(invoice, request.amount(), tenantTime.today(billingAccessService.requireCompanyTenantId()));

        validateReceiptReference(tenantId, invoice.getId(), request, -1L);
        Payment payment = new Payment();
        payment.setTenantId(tenantId);
        payment.setInvoice(invoice);
        payment.setPaymentNumber(paymentNumberGenerator.generate(tenantId));
        paymentMapper.apply(payment, request);

        boolean applyImmediately = request.applyImmediately() == null || request.applyImmediately();
        Object oldInvoiceSnapshot = snapshot(invoice);
        if (applyImmediately) {
            BigDecimal resultingBalance = invoiceFinancialService.applyPayment(invoice, payment.getAmount(),
                    tenantTime.today(billingAccessService.requireCompanyTenantId()));
            payment.setStatus(paymentMapper.resolveAppliedStatus(resultingBalance));
        } else {
            payment.setStatus(PaymentStatus.RECORDED);
        }

        Payment saved = paymentRepository.save(payment);
        if (idempotency != null) {
            idempotency.setPaymentId(saved.getId());
        }
        recordPaymentAudit(saved, "CREATED", "Payment " + saved.getPaymentNumber() + " was recorded.", null,
                snapshot(saved));
        if (applyImmediately) {
            recordInvoiceAudit(invoice, "PAYMENT_APPLIED",
                    "Payment " + saved.getPaymentNumber() + " was applied to invoice " + invoice.getInvoiceNumber()
                            + ".",
                    oldInvoiceSnapshot,
                    snapshot(invoice));
        }
        notificationEventService.publishPaymentRecorded(saved, applyImmediately);
        return paymentMapper.toDetail(saved,
                InvoiceStatusWorkflow.resolveEffectiveStatus(invoice, tenantTime.today(billingAccessService.requireCompanyTenantId())));
    }

    private void validateReceiptReference(String tenant, Long invoice, PaymentUpsertRequest request, Long excludedId) {
        String reference = request.externalTransactionId();
        if ((reference == null || reference.isBlank()) && request.paymentMethod() != com.transportplatform.tms.features.billing.domain.PaymentMethod.CASH)
            throw validationFailure("Enter the original receipt or transaction ID for this payment method.");
        if (reference != null && !reference.isBlank() && paymentRepository
                .existsByTenantIdAndInvoiceIdAndExternalTransactionIdIgnoreCaseAndIdNot(tenant, invoice, reference.trim(), excludedId))
            throw validationFailure("This receipt reference is already recorded for this invoice. Review the existing payment before recording it again.");
    }

    @Transactional
    public PaymentDetailResponse updateCompanyPayment(Long paymentId, PaymentUpsertRequest request) {
        billingAccessService.requireCompanyTenantIdForWrite(TransportPermission.PAYMENT_UPDATE);
        billingAccessService.lockFinancialWrites();
        Payment payment = billingAccessService.findPaymentForCompanyScope(paymentId);
        PaymentStatusWorkflow.ensureCanUpdate(payment);
        if(request.paymentMethod()==com.transportplatform.tms.features.billing.domain.PaymentMethod.CREDIT_NOTE)throw validationFailure("Apply an issued credit note through the credit-note workflow.");
        Invoice invoice = billingAccessService.findInvoiceForCompanyScope(request.invoiceId());
        validateInvoiceAcceptsPayment(invoice, request.amount(), tenantTime.today(billingAccessService.requireCompanyTenantId()));
        validateReceiptReference(payment.getTenantId(), invoice.getId(), request, paymentId);
        Object oldSnapshot = snapshot(payment);
        payment.setInvoice(invoice);
        paymentMapper.apply(payment, request);
        Payment saved = paymentRepository.save(payment);
        recordPaymentAudit(saved, "UPDATED", "Payment " + saved.getPaymentNumber() + " was updated.", oldSnapshot,
                snapshot(saved));
        return paymentMapper.toDetail(saved,
                InvoiceStatusWorkflow.resolveEffectiveStatus(saved.getInvoice(), tenantTime.today(billingAccessService.requireCompanyTenantId())));
    }

    @Transactional
    public PaymentDetailResponse applyCompanyPayment(Long paymentId) {
        billingAccessService.requireCompanyTenantIdForWrite(TransportPermission.PAYMENT_APPLY);
        billingAccessService.lockFinancialWrites();
        Payment payment = billingAccessService.findPaymentForCompanyScope(paymentId);
        PaymentStatusWorkflow.ensureCanApply(payment);
        Invoice invoice = payment.getInvoice();
        validateInvoiceAcceptsPayment(invoice, payment.getAmount(), tenantTime.today(billingAccessService.requireCompanyTenantId()));
        Object oldPaymentSnapshot = snapshot(payment);
        Object oldInvoiceSnapshot = snapshot(invoice);
        BigDecimal resultingBalance = invoiceFinancialService.applyPayment(invoice, payment.getAmount(),
                tenantTime.today(billingAccessService.requireCompanyTenantId()));
        payment.setStatus(paymentMapper.resolveAppliedStatus(resultingBalance));
        Payment saved = paymentRepository.save(payment);
        recordPaymentAudit(saved, "APPLIED", "Payment " + saved.getPaymentNumber() + " was applied.",
                oldPaymentSnapshot, snapshot(saved));
        recordInvoiceAudit(invoice, "PAYMENT_APPLIED",
                "Payment " + saved.getPaymentNumber() + " was applied to invoice " + invoice.getInvoiceNumber() + ".",
                oldInvoiceSnapshot,
                snapshot(invoice));
        notificationEventService.publishPaymentApplied(saved);
        return paymentMapper.toDetail(saved,
                InvoiceStatusWorkflow.resolveEffectiveStatus(invoice, tenantTime.today(billingAccessService.requireCompanyTenantId())));
    }

    @Transactional
    public PaymentDetailResponse voidCompanyPayment(Long paymentId, PaymentVoidRequest request) {
        billingAccessService.requireCompanyTenantIdForWrite(TransportPermission.PAYMENT_VOID);
        billingAccessService.lockFinancialWrites();
        Payment payment = billingAccessService.findPaymentForCompanyScope(paymentId);
        PaymentStatusWorkflow.ensureCanVoid(payment);
        Object oldPaymentSnapshot = snapshot(payment);
        Invoice invoice = payment.getInvoice();
        Object oldInvoiceSnapshot = snapshot(invoice);
        if (payment.getStatus() == PaymentStatus.APPLIED || payment.getStatus() == PaymentStatus.PARTIALLY_APPLIED) {
            invoiceFinancialService.reversePayment(invoice, payment.getAmount(), tenantTime.today(billingAccessService.requireCompanyTenantId()));
            recordInvoiceAudit(invoice, "PAYMENT_REVERSED",
                    "Payment " + payment.getPaymentNumber() + " was voided and reversed from invoice "
                            + invoice.getInvoiceNumber() + ".",
                    oldInvoiceSnapshot,
                    snapshot(invoice));
        }
        payment.setStatus(PaymentStatus.VOID);
        payment.setVoidReason(request.reason().trim());
        Payment saved = paymentRepository.save(payment);
        recordPaymentAudit(saved, "VOIDED", "Payment " + saved.getPaymentNumber() + " was voided.",
                oldPaymentSnapshot,
                snapshot(saved));
        return paymentMapper.toDetail(saved,
                InvoiceStatusWorkflow.resolveEffectiveStatus(invoice, tenantTime.today(billingAccessService.requireCompanyTenantId())));
    }

    public long countTotalPayments(String tenantId) {
        return paymentRepository.countByTenantId(tenantId);
    }

    public BigDecimal calculateCollectedAmount(String tenantId) {
        if(!java.util.Objects.equals(tenantId,billingAccessService.requireCompanyTenantId())) throw validationFailure("Payment totals are restricted to your company.");
        return queries.collected(tenantId);
    }

    private void validateInvoiceAcceptsPayment(Invoice invoice, BigDecimal amount, LocalDate today) {
        if (invoice.getStatus() == InvoiceStatus.DRAFT) {
            throw validationFailure("Draft invoices cannot accept payments.");
        }
        if (invoice.getStatus() == InvoiceStatus.VOID) {
            throw validationFailure("Void invoices cannot accept payments.");
        }
        if (InvoiceStatusWorkflow.resolveEffectiveStatus(invoice, today) == InvoiceStatus.PAID
                || invoice.getBalanceDue().compareTo(BigDecimal.ZERO) <= 0) {
            throw validationFailure("This invoice does not have an outstanding balance available for payment.");
        }
        if (amount.setScale(2, RoundingMode.HALF_UP).compareTo(invoice.getBalanceDue()) > 0) {
            throw validationFailure("Payment amount cannot exceed the current outstanding invoice balance.");
        }
        if (invoice.getInvoiceDate() != null && invoice.getInvoiceDate().isAfter(tenantTime.today(billingAccessService.requireCompanyTenantId()).plusYears(5))) {
            throw validationFailure("Invoice context is invalid for payment recording.");
        }
    }

    private void recordPaymentAudit(Payment payment, String action, String summary, Object oldValue, Object newValue) {
        auditLogService.record(new AuditLogCommand(
                null,
                payment.getTenantId(),
                "PAYMENT",
                action,
                "PAYMENT",
                payment.getId() == null ? payment.getPaymentNumber() : payment.getId().toString(),
                summary,
                oldValue,
                newValue));
    }

    private void recordInvoiceAudit(Invoice invoice, String action, String summary, Object oldValue, Object newValue) {
        auditLogService.record(new AuditLogCommand(
                null,
                invoice.getTenantId(),
                "INVOICE",
                action,
                "INVOICE",
                invoice.getId() == null ? invoice.getInvoiceNumber() : invoice.getId().toString(),
                summary,
                oldValue,
                newValue));
    }

    private Object snapshot(Payment payment) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("id", payment.getId());
        values.put("paymentNumber", payment.getPaymentNumber());
        values.put("invoiceId", payment.getInvoice() == null ? null : payment.getInvoice().getId());
        values.put("invoiceNumber", payment.getInvoice() == null ? null : payment.getInvoice().getInvoiceNumber());
        values.put("paymentDate", payment.getPaymentDate());
        values.put("amount", payment.getAmount());
        values.put("paymentMethod", payment.getPaymentMethod() == null ? null : payment.getPaymentMethod().name());
        values.put("referenceNumber", payment.getReferenceNumber());
        values.put("payerName", payment.getPayerName());
        values.put("status", payment.getStatus() == null ? null : payment.getStatus().name());
        values.put("voidReason", payment.getVoidReason());
        return values;
    }

    private Object snapshot(Invoice invoice) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("id", invoice.getId());
        values.put("invoiceNumber", invoice.getInvoiceNumber());
        values.put("amountPaid", invoice.getAmountPaid());
        values.put("balanceDue", invoice.getBalanceDue());
        values.put("status", invoice.getStatus() == null ? null : invoice.getStatus().name());
        return values;
    }

    private ApiException validationFailure(String message) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, message);
    }

    private String resolveSortField(String sortBy) {
        String resolved = sortBy == null ? "updatedAt" : sortBy;
        return switch (resolved) {
            case "createdAt", "updatedAt", "paymentNumber", "paymentDate", "amount", "status" -> resolved;
            default -> "updatedAt";
        };
    }
}