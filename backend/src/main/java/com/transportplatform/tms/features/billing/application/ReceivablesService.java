package com.transportplatform.tms.features.billing.application;

import com.transportplatform.tms.features.settings.application.TenantTimeService;
import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.features.audit.application.AuditLogCommand;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.billing.api.request.CollectionNoteUpsertRequest;
import com.transportplatform.tms.features.billing.api.response.AgingBucketSummaryResponse;
import com.transportplatform.tms.features.billing.api.response.CollectionNoteResponse;
import com.transportplatform.tms.features.billing.api.response.ReceivablesSummaryResponse;
import com.transportplatform.tms.features.billing.domain.CollectionNote;
import com.transportplatform.tms.features.billing.domain.CollectionNoteRepository;
import com.transportplatform.tms.features.billing.domain.Invoice;
import com.transportplatform.tms.features.billing.domain.InvoiceAgingBucket;
import com.transportplatform.tms.features.billing.domain.InvoiceStatus;
import com.transportplatform.tms.features.billing.domain.PaymentRepository;
import com.transportplatform.tms.features.billing.domain.PaymentStatus;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReceivablesService {

    @org.springframework.beans.factory.annotation.Autowired private ReceivablesQueries queries;
    private final BillingAccessService billingAccessService;
    private final CollectionNoteRepository collectionNoteRepository;
    private final PaymentRepository paymentRepository;
    private final InvoiceFinancialService invoiceFinancialService;
    private final AuditLogService auditLogService;
    private final Clock clock;
    private final TenantTimeService tenantTime;

    public ReceivablesService(BillingAccessService billingAccessService,
            CollectionNoteRepository collectionNoteRepository,
            PaymentRepository paymentRepository,
            InvoiceFinancialService invoiceFinancialService,
            AuditLogService auditLogService,
            Clock clock,
            TenantTimeService tenantTime) {
        this.billingAccessService = billingAccessService;
        this.collectionNoteRepository = collectionNoteRepository;
        this.paymentRepository = paymentRepository;
        this.invoiceFinancialService = invoiceFinancialService;
        this.auditLogService = auditLogService;
        this.clock = clock;
        this.tenantTime = tenantTime;
    }

    @Transactional(readOnly = true)
    public ReceivablesSummaryResponse getCompanyReceivablesSummary() {
        String tenantId = billingAccessService.requireCompanyTenantId(TransportPermission.RECEIVABLES_VIEW);
        return getReceivablesSummary(tenantId);
    }

    @Transactional(readOnly = true)
    public ReceivablesSummaryResponse getReceivablesSummary(String tenantId) {
        if (!java.util.Objects.equals(tenantId, billingAccessService.requireCompanyTenantId()))
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, "Receivables are restricted to your company.");
        return queries.summary(tenantId, tenantTime.today(tenantId));
    }

    @Transactional(readOnly = true)
    public List<CollectionNoteResponse> listCompanyInvoiceCollectionNotes(Long invoiceId) {
        billingAccessService.requireCompanyTenantId(TransportPermission.RECEIVABLES_COLLECTION_NOTE_VIEW);
        Invoice invoice = billingAccessService.findInvoiceForCompanyScope(invoiceId);
        return collectionNoteRepository
                .findAllByInvoiceIdAndTenantIdOrderByCreatedAtDesc(invoice.getId(), invoice.getTenantId())
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public CollectionNoteResponse addCollectionNote(Long invoiceId, CollectionNoteUpsertRequest request) {
        billingAccessService.requireCompanyTenantIdForWrite(TransportPermission.RECEIVABLES_COLLECTION_NOTE_CREATE);
        billingAccessService.lockFinancialWrites();
        Invoice invoice = billingAccessService.findInvoiceForCompanyScope(invoiceId);
        if (!invoiceFinancialService.isReceivable(invoice)) {
            throw validationFailure(
                    "Collection notes are only available for invoices with an outstanding receivable balance.");
        }
        CollectionNote note = new CollectionNote();
        note.setTenantId(invoice.getTenantId());
        note.setInvoice(invoice);
        note.setContactMethod(request.contactMethod());
        note.setNote(request.note().trim());
        note.setNextFollowUpDate(request.nextFollowUpDate());
        CollectionNote saved = collectionNoteRepository.save(note);
        auditLogService.record(new AuditLogCommand(
                null,
                invoice.getTenantId(),
                "RECEIVABLES",
                "COLLECTION_NOTE_ADDED",
                "INVOICE",
                invoice.getId().toString(),
                "A collection note was added to invoice " + invoice.getInvoiceNumber() + ".",
                null,
                snapshot(saved)));
        return toResponse(saved);
    }

    private CollectionNoteResponse toResponse(CollectionNote note) {
        return new CollectionNoteResponse(
                note.getId(),
                note.getInvoice().getId(),
                note.getContactMethod(),
                note.getNote(),
                note.getNextFollowUpDate(),
                note.getCreatedBy(),
                note.getCreatedAt(),
                note.getUpdatedBy(),
                note.getUpdatedAt());
    }

    private Object snapshot(CollectionNote note) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("id", note.getId());
        values.put("invoiceId", note.getInvoice().getId());
        values.put("contactMethod", note.getContactMethod() == null ? null : note.getContactMethod().name());
        values.put("note", note.getNote());
        values.put("nextFollowUpDate", note.getNextFollowUpDate());
        return values;
    }

    private ApiException validationFailure(String message) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, message);
    }

    private static final class AgingAccumulator {
        private long count;
        private BigDecimal amount = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        void add(BigDecimal value) {
            count++;
            amount = amount.add(value).setScale(2, RoundingMode.HALF_UP);
        }

        long count() {
            return count;
        }

        BigDecimal amount() {
            return amount;
        }
    }
}