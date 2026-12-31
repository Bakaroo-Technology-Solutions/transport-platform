package com.transportplatform.tms.features.riderguardianportal.api;

import java.time.LocalDate;
import java.util.List;

import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.transportplatform.tms.common.response.ApiResponse;
import com.transportplatform.tms.common.response.PageResponse;
import com.transportplatform.tms.features.billing.api.response.InvoiceSummaryResponse;
import com.transportplatform.tms.features.billing.api.response.PaymentSummaryResponse;
import com.transportplatform.tms.features.billing.domain.InvoiceStatus;
import com.transportplatform.tms.features.billing.domain.PaymentStatus;
import com.transportplatform.tms.features.location.api.response.DriverLocationSnapshotResponse;
import com.transportplatform.tms.features.portalcommon.api.response.PortalRideSummaryResponse;
import com.transportplatform.tms.features.ride.api.request.CancelRideRequest;
import com.transportplatform.tms.features.ride.domain.RideStatus;
import com.transportplatform.tms.features.riderguardianportal.api.request.RiderGuardianPortalProfileUpdateRequest;
import com.transportplatform.tms.features.riderguardianportal.api.request.RiderGuardianPortalRideCreateRequest;
import com.transportplatform.tms.features.riderguardianportal.api.response.RiderGuardianPortalDashboardResponse;
import com.transportplatform.tms.features.riderguardianportal.api.response.RiderGuardianPortalLinkedRiderResponse;
import com.transportplatform.tms.features.riderguardianportal.api.response.RiderGuardianPortalProfileResponse;
import com.transportplatform.tms.features.riderguardianportal.api.response.RiderGuardianPortalRideDetailResponse;
import com.transportplatform.tms.features.riderguardianportal.application.RiderGuardianPortalService;

import jakarta.validation.Valid;

@RestController
@PreAuthorize("hasAnyRole('RIDER','GUARDIAN')")
public class RiderGuardianPortalController {

    private final RiderGuardianPortalService service;
    private final com.transportplatform.tms.features.riderguardianportal.application.PortalBookingIdempotencyService bookings;

    public RiderGuardianPortalController(RiderGuardianPortalService service, com.transportplatform.tms.features.riderguardianportal.application.PortalBookingIdempotencyService bookings) {
        this.bookings=bookings;
        this.service = service;
    }

    @GetMapping("/portal/rider/saved-locations")
    @PreAuthorize("hasRole('RIDER') and hasAuthority('PERMISSION_RIDER_PORTAL_SAVED_LOCATION_MANAGE')")
    public ApiResponse<java.util.List<RiderGuardianPortalService.SavedLocation>> savedLocations(@RequestParam(required=false) Long riderId) {
        return ApiResponse.success(service.savedLocations(riderId));
    }

    @GetMapping("/portal/rider/dashboard")
    @PreAuthorize("(hasRole('RIDER') and hasAuthority('PERMISSION_RIDER_PORTAL_TRIP_VIEW')) or (hasRole('GUARDIAN') and hasAuthority('PERMISSION_GUARDIAN_PORTAL_TRIP_VIEW'))")
    public ApiResponse<RiderGuardianPortalDashboardResponse> getDashboard() {
        return ApiResponse.success(service.getDashboard());
    }

    @GetMapping("/portal/rider/profile")
    @PreAuthorize("(hasRole('RIDER') and hasAuthority('PERMISSION_RIDER_PORTAL_TRIP_VIEW')) or (hasRole('GUARDIAN') and hasAuthority('PERMISSION_GUARDIAN_PORTAL_TRIP_VIEW'))")
    public ApiResponse<RiderGuardianPortalProfileResponse> getProfile() {
        return ApiResponse.success(service.getProfile());
    }

    @PutMapping("/portal/rider/profile")
    @PreAuthorize("(hasRole('RIDER') and hasAuthority('PERMISSION_RIDER_PORTAL_PROFILE_UPDATE')) or (hasRole('GUARDIAN') and hasAuthority('PERMISSION_GUARDIAN_PORTAL_PROFILE_UPDATE'))")
    public ApiResponse<RiderGuardianPortalProfileResponse> updateProfile(
            @Valid @RequestBody RiderGuardianPortalProfileUpdateRequest request) {
        return ApiResponse.success(service.updateProfile(request));
    }

    @GetMapping("/portal/rider/linked-riders")
    @PreAuthorize("hasRole('GUARDIAN') and hasAuthority('PERMISSION_GUARDIAN_PORTAL_LINKED_RIDER_VIEW')")
    public ApiResponse<List<RiderGuardianPortalLinkedRiderResponse>> getLinkedRiders() {
        return ApiResponse.success(service.getLinkedRiders());
    }

    @GetMapping("/portal/rider/rides")
    @PreAuthorize("(hasRole('RIDER') and hasAuthority('PERMISSION_RIDER_PORTAL_TRIP_VIEW')) or (hasRole('GUARDIAN') and hasAuthority('PERMISSION_GUARDIAN_PORTAL_TRIP_VIEW'))")
    public ApiResponse<PageResponse<PortalRideSummaryResponse>> searchRides(
            @RequestParam(defaultValue = "") String keyword,
            @RequestParam(required = false) RideStatus status,
            @RequestParam(required = false) PortalTripView view,
            @RequestParam(required = false) LocalDate fromDate,
            @RequestParam(required = false) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "scheduledPickupAt") String sortBy,
            @RequestParam(defaultValue = "ASC") Sort.Direction sortDirection) {
        return ApiResponse
                .success(service.searchRides(keyword, status, fromDate, toDate, page, size, sortBy, sortDirection, view));
    }

    @GetMapping("/portal/rider/rides/{rideId}")
    @PreAuthorize("(hasRole('RIDER') and hasAuthority('PERMISSION_RIDER_PORTAL_TRIP_VIEW')) or (hasRole('GUARDIAN') and hasAuthority('PERMISSION_GUARDIAN_PORTAL_TRIP_VIEW'))")
    public ApiResponse<RiderGuardianPortalRideDetailResponse> getRide(@PathVariable Long rideId) {
        return ApiResponse.success(service.getRide(rideId));
    }

    @PostMapping("/portal/rider/rides")
    @PreAuthorize("(hasRole('RIDER') and hasAuthority('PERMISSION_RIDER_PORTAL_BOOKING_CREATE')) or (hasRole('GUARDIAN') and hasAuthority('PERMISSION_GUARDIAN_PORTAL_BOOKING_CREATE'))")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<RiderGuardianPortalRideDetailResponse> createRide(
            @Valid @RequestBody RiderGuardianPortalRideCreateRequest request,
            @org.springframework.web.bind.annotation.RequestHeader(value="Idempotency-Key",required=false) String key) {
        return ApiResponse.success(bookings.create(request,key));
    }

    @PostMapping("/portal/rider/rides/{rideId}/cancel")
    @PreAuthorize("hasRole('RIDER') and hasAuthority('PERMISSION_RIDER_PORTAL_BOOKING_CANCEL')")
    public ApiResponse<RiderGuardianPortalRideDetailResponse> cancelRide(@PathVariable Long rideId,
            @Valid @RequestBody CancelRideRequest request) {
        return ApiResponse.success(service.cancelRide(rideId, request));
    }

    @GetMapping("/portal/rider/rides/{rideId}/location-history")
    @PreAuthorize("(hasRole('RIDER') and hasAuthority('PERMISSION_RIDER_PORTAL_TRIP_VIEW')) or (hasRole('GUARDIAN') and hasAuthority('PERMISSION_GUARDIAN_PORTAL_TRIP_VIEW'))")
    public ApiResponse<java.util.List<DriverLocationSnapshotResponse>> getRideLocationHistory(@PathVariable Long rideId) {
        return ApiResponse.success(service.getRideLocationHistory(rideId));
    }

    @GetMapping("/portal/rider/rides/{rideId}/location-snapshot")
    @PreAuthorize("(hasRole('RIDER') and hasAuthority('PERMISSION_RIDER_PORTAL_TRIP_VIEW')) or (hasRole('GUARDIAN') and hasAuthority('PERMISSION_GUARDIAN_PORTAL_TRIP_VIEW'))")
    public ApiResponse<DriverLocationSnapshotResponse> getRideLocationSnapshot(@PathVariable Long rideId) {
        return ApiResponse.success(service.getRideLocationSnapshot(rideId));
    }

    @GetMapping("/portal/rider/invoices")
    @PreAuthorize("(hasRole('RIDER') and hasAuthority('PERMISSION_RIDER_PORTAL_BILLING_VIEW')) or (hasRole('GUARDIAN') and hasAuthority('PERMISSION_GUARDIAN_PORTAL_BILLING_VIEW'))")
    public ApiResponse<PageResponse<InvoiceSummaryResponse>> searchInvoices(
            @RequestParam(defaultValue = "") String keyword,
            @RequestParam(required = false) InvoiceStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "invoiceDate") String sortBy,
            @RequestParam(defaultValue = "DESC") Sort.Direction sortDirection) {
        return ApiResponse.success(service.searchInvoices(keyword, status, page, size, sortBy, sortDirection));
    }

    @GetMapping("/portal/rider/payments")
    @PreAuthorize("(hasRole('RIDER') and hasAuthority('PERMISSION_RIDER_PORTAL_BILLING_VIEW')) or (hasRole('GUARDIAN') and hasAuthority('PERMISSION_GUARDIAN_PORTAL_BILLING_VIEW'))")
    public ApiResponse<PageResponse<PaymentSummaryResponse>> searchPayments(
            @RequestParam(defaultValue = "") String keyword,
            @RequestParam(required = false) PaymentStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "paymentDate") String sortBy,
            @RequestParam(defaultValue = "DESC") Sort.Direction sortDirection) {
        return ApiResponse.success(service.searchPayments(keyword, status, page, size, sortBy, sortDirection));
    }
}
