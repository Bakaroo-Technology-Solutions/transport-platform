package com.transportplatform.tms.common.idempotency;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.transportplatform.tms.features.billing.api.request.InvoiceLineItemUpsertRequest;
import com.transportplatform.tms.features.billing.api.request.ManualInvoiceGenerationRequest;
import com.transportplatform.tms.features.billing.domain.BillToType;
import com.transportplatform.tms.features.billing.domain.ChargeSourceType;
import com.transportplatform.tms.features.billing.api.adjustment.BillingAdjustmentRecords.RefundRequest;
import com.transportplatform.tms.features.organization.domain.ServiceType;
import com.transportplatform.tms.features.ride.domain.RidePurpose;
import com.transportplatform.tms.features.ride.domain.RideTripType;
import com.transportplatform.tms.features.riderguardianportal.api.request.RiderGuardianPortalRideCreateRequest;
import com.transportplatform.tms.features.settings.domain.FundingSource;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;

public class LegacyIdempotencyFingerprintTest {
    private final LegacyIdempotencyFingerprint fingerprints = new LegacyIdempotencyFingerprint();

    @Test
    void retainsPreJackson3PropertyOrderAndIsoDateEncoding() {
        record BookingRequest(String zulu, String alpha, LocalDateTime pickupAt) {}
        var payload = List.of(
                "BOOKING",
                new BookingRequest("last", "first", LocalDateTime.of(2026, 4, 5, 6, 7, 8)));

        assertEquals("9b77a89acc2a53323813a7df3e4f65c2c7107ec16e2d230fbe08ad709f216d7d", fingerprints.hash(payload));
    }

    @Test
    void retainsPreJackson3InvoiceTimestampEncoding() {
        assertEquals("90b61f6cd9cb61dd9c8364937057040efb94f2cdd23c55b0078b8ab0d515a88f",
                fingerprints.hashInvoiceRequest(invoiceRequest()));
    }

    @Test
    void retainsPreJackson3BillingAdjustmentFingerprint() {
        var request = new RefundRequest(new BigDecimal("12.34"), "R-17", "Returned payment");

        assertEquals("a0c2b5b4de81749acbca719c734eefb50b0165b572ab1e02640f7dfa64053ed2",
                fingerprints.hash(List.of("REFUND", List.of(17L, request))));
    }

    @Test
    void retainsPreJackson3PortalBookingFingerprint() {
        assertEquals("bd17f4b8cb70e146ca1c6ef9f32dbeb59b9911ae301c64f3210cb32d5062cea1",
                fingerprints.hash(portalRequest()));
    }

    public static ManualInvoiceGenerationRequest invoiceRequest() {
        var lineItem = new InvoiceLineItemUpsertRequest(
                "Test ride",
                ChargeSourceType.RIDE,
                11L,
                null,
                BigDecimal.ONE,
                new BigDecimal("12.34"),
                LocalDate.of(2026, 1, 15),
                "January service",
                null);
        return new ManualInvoiceGenerationRequest(
                BillToType.RIDER,
                9L,
                null,
                null,
                List.of(11L),
                null,
                null,
                LocalDate.of(2026, 1, 1),
                LocalDate.of(2026, 1, 31),
                null,
                null,
                null,
                LocalDate.of(2026, 2, 1),
                LocalDate.of(2026, 3, 1),
                "USD",
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                new BigDecimal("12.34"),
                "Approved",
                null,
                List.of(lineItem));
    }

    private RiderGuardianPortalRideCreateRequest portalRequest() {
        return new RiderGuardianPortalRideCreateRequest(
                null,
                null,
                ServiceType.NEMT,
                RideTripType.ROUND_TRIP,
                "1 Main St",
                null,
                "Town",
                "ST",
                "10000",
                "US",
                "2 Main St",
                null,
                "Town",
                "ST",
                "10001",
                "US",
                LocalDateTime.of(2026, 4, 1, 8, 0),
                LocalDateTime.of(2026, 4, 1, 9, 0),
                LocalDateTime.of(2026, 4, 1, 10, 0),
                LocalDateTime.of(2026, 4, 1, 11, 0),
                false,
                false,
                0,
                null,
                RidePurpose.MEDICAL_APPOINTMENT,
                FundingSource.MEDICAID);
    }
}
