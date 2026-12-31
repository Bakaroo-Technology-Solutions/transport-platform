package com.transportplatform.tms.features.billing.application;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.common.security.CurrentAuthenticatedUserService;
import com.transportplatform.tms.features.role.domain.TransportPermission;
import com.transportplatform.tms.features.role.application.TransactionalStaffAuthorizationService;
import com.transportplatform.tms.features.billing.domain.Invoice;
import com.transportplatform.tms.features.billing.domain.InvoiceLineItem;
import com.transportplatform.tms.features.billing.domain.InvoiceLineItemRepository;
import com.transportplatform.tms.features.billing.domain.InvoiceRepository;
import com.transportplatform.tms.features.billing.domain.CollectionNote;
import com.transportplatform.tms.features.billing.domain.CollectionNoteRepository;
import com.transportplatform.tms.features.billing.domain.Payment;
import com.transportplatform.tms.features.billing.domain.PaymentRepository;
import com.transportplatform.tms.features.billing.domain.PaymentStatus;
import com.transportplatform.tms.features.billing.domain.PricingRule;
import com.transportplatform.tms.features.billing.domain.PricingRuleRepository;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
public class BillingAccessService {

    private final CurrentAuthenticatedUserService currentAuthenticatedUserService;
    private final TransactionalStaffAuthorizationService transactionalAuthorization;
    private final PricingRuleRepository pricingRuleRepository;
    @org.springframework.beans.factory.annotation.Autowired
    private com.transportplatform.tms.common.concurrency.WorkflowLockService locks;
    private final InvoiceRepository invoiceRepository;
    private final InvoiceLineItemRepository invoiceLineItemRepository;
    private final PaymentRepository paymentRepository;
    private final CollectionNoteRepository collectionNoteRepository;

    public BillingAccessService(CurrentAuthenticatedUserService currentAuthenticatedUserService,
            TransactionalStaffAuthorizationService transactionalAuthorization,
            PricingRuleRepository pricingRuleRepository,
            InvoiceRepository invoiceRepository,
            InvoiceLineItemRepository invoiceLineItemRepository,
            PaymentRepository paymentRepository,
            CollectionNoteRepository collectionNoteRepository) {
        this.currentAuthenticatedUserService = currentAuthenticatedUserService;
        this.transactionalAuthorization = transactionalAuthorization;
        this.pricingRuleRepository = pricingRuleRepository;
        this.invoiceRepository = invoiceRepository;
        this.invoiceLineItemRepository = invoiceLineItemRepository;
        this.paymentRepository = paymentRepository;
        this.collectionNoteRepository = collectionNoteRepository;
    }

    @org.springframework.beans.factory.annotation.Autowired
    private com.transportplatform.tms.features.saas.application.TenantModulePolicy modules;

    public String requireCompanyTenantId() {
        AuthenticatedUser user = currentAuthenticatedUserService.requireCurrentUser();
        if (user.tenantId() == null || user.tenantId().isBlank()) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "A tenant-scoped account is required for billing operations.");
        }
        modules.requireEnabled(user.tenantId(), "BILLING");
        return user.tenantId();
    }

    public String requireCompanyTenantId(TransportPermission permission) {
        AuthenticatedUser user = currentAuthenticatedUserService.requireCurrentUser();
        boolean authorized = user.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("PERMISSION_" + permission.name()));
        if (!authorized || user.tenantId() == null || user.tenantId().isBlank()) {
            throw new ApiException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "The required billing permission is not assigned.");
        }
        modules.requireEnabled(user.tenantId(), "BILLING");
        return user.tenantId();
    }

    public String requireCompanyTenantIdForWrite(TransportPermission permission) {
        AuthenticatedUser user = transactionalAuthorization.requirePermission(permission);
        if (user.tenantId() == null || user.tenantId().isBlank()) {
            throw new ApiException(
                    ErrorCode.FORBIDDEN,
                    HttpStatus.FORBIDDEN,
                    "A tenant-scoped account is required for billing operations.");
        }
        modules.requireEnabled(user.tenantId(), "BILLING");
        return user.tenantId();
    }

    /** Acquire before any financial read to serialize invoice/payment/line-item transitions. */
    public void lockFinancialWrites() {
        var authentication = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof AuthenticatedUser user)
                || user.tenantId() == null || user.tenantId().isBlank())
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, "A tenant-scoped account is required.");
        // No snapshot-producing read may precede this lock: waiting writers must see committed balances.
        locks.lock(user.tenantId(), "FINANCE", 0);
        requireCompanyTenantId();
    }

    public PricingRule findPricingRuleForCompanyScope(Long pricingRuleId) {
        String tenantId = requireCompanyTenantId();
        return pricingRuleRepository.findByIdAndTenantId(pricingRuleId, tenantId)
                .orElseThrow(() -> new ApiException(
                        ErrorCode.RESOURCE_NOT_FOUND,
                        HttpStatus.NOT_FOUND,
                        "Pricing rule was not found."));
    }

    public Invoice findInvoiceForCompanyScope(Long invoiceId) {
        String tenantId = requireCompanyTenantId();
        return invoiceRepository.findByIdAndTenantId(invoiceId, tenantId)
                .orElseThrow(() -> new ApiException(
                        ErrorCode.RESOURCE_NOT_FOUND,
                        HttpStatus.NOT_FOUND,
                        "Invoice was not found."));
    }

    public InvoiceLineItem findInvoiceLineItemForCompanyScope(Long lineItemId) {
        String tenantId = requireCompanyTenantId();
        return invoiceLineItemRepository.findByIdAndTenantId(lineItemId, tenantId)
                .orElseThrow(() -> new ApiException(
                        ErrorCode.RESOURCE_NOT_FOUND,
                        HttpStatus.NOT_FOUND,
                        "Invoice line item was not found."));
    }

    public Payment findPaymentForCompanyScope(Long paymentId) {
        String tenantId = requireCompanyTenantId();
        return paymentRepository.findByIdAndTenantId(paymentId, tenantId)
                .orElseThrow(() -> new ApiException(
                        ErrorCode.RESOURCE_NOT_FOUND,
                        HttpStatus.NOT_FOUND,
                        "Payment was not found."));
    }

    public CollectionNote findCollectionNoteForCompanyScope(Long collectionNoteId) {
        String tenantId = requireCompanyTenantId();
        return collectionNoteRepository.findByIdAndTenantId(collectionNoteId, tenantId)
                .orElseThrow(() -> new ApiException(
                        ErrorCode.RESOURCE_NOT_FOUND,
                        HttpStatus.NOT_FOUND,
                        "Collection note was not found."));
    }

    public boolean invoiceHasActivePayments(Invoice invoice) {
        return paymentRepository.existsByInvoiceIdAndTenantIdAndStatusIn(
                invoice.getId(),
                invoice.getTenantId(),
                List.of(PaymentStatus.RECORDED, PaymentStatus.APPLIED, PaymentStatus.PARTIALLY_APPLIED, PaymentStatus.PARTIALLY_REFUNDED));
    }

    public List<Invoice> findAllInvoicesForTenant(String tenantId) {
        String authorizedTenant = requireCompanyTenantId();
        if (!java.util.Objects.equals(authorizedTenant, tenantId)) throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, "Invoice access is restricted to your company.");
        return invoiceRepository.findAllByTenantId(authorizedTenant);
    }
}
