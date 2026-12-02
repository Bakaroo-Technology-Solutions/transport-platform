package com.transportplatform.tms.features.riderguardianportal.application;

import com.transportplatform.tms.features.settings.application.TenantTimeService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.response.PageResponse;
import com.transportplatform.tms.features.audit.application.AuditLogCommand;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.billing.api.response.InvoiceSummaryResponse;
import com.transportplatform.tms.features.billing.api.response.PaymentSummaryResponse;
import com.transportplatform.tms.features.billing.application.InvoiceFinancialService;
import com.transportplatform.tms.features.billing.application.InvoiceMapper;
import com.transportplatform.tms.features.billing.application.InvoiceSpecifications;
import com.transportplatform.tms.features.billing.application.InvoiceStatusWorkflow;
import com.transportplatform.tms.features.billing.application.PaymentMapper;
import com.transportplatform.tms.features.billing.application.PaymentSpecifications;
import com.transportplatform.tms.features.billing.domain.Invoice;
import com.transportplatform.tms.features.billing.domain.InvoiceRepository;
import com.transportplatform.tms.features.billing.domain.InvoiceStatus;
import com.transportplatform.tms.features.billing.domain.PaymentRepository;
import com.transportplatform.tms.features.billing.domain.PaymentStatus;
import com.transportplatform.tms.features.location.api.response.DriverLocationSnapshotResponse;
import com.transportplatform.tms.features.location.application.DriverLocationSnapshotMapper;
import com.transportplatform.tms.features.location.domain.DriverLocationSnapshotRepository;
import com.transportplatform.tms.features.notification.application.NotificationEventService;
import com.transportplatform.tms.features.notification.domain.NotificationReadStatus;
import com.transportplatform.tms.features.notification.domain.NotificationRepository;
import com.transportplatform.tms.features.notification.domain.NotificationStatus;
import com.transportplatform.tms.features.portalaccess.domain.PortalSubjectType;
import com.transportplatform.tms.features.portalcommon.api.response.PortalRideSummaryResponse;
import com.transportplatform.tms.features.ride.api.request.CancelRideRequest;
import com.transportplatform.tms.features.ride.api.request.RideUpsertRequest;
import com.transportplatform.tms.features.ride.application.RideCodeGenerator;
import com.transportplatform.tms.features.ride.application.RideMapper;
import com.transportplatform.tms.features.ride.application.RideReferenceValidationService;
import com.transportplatform.tms.features.ride.application.RideStatusWorkflow;
import com.transportplatform.tms.features.ride.domain.Ride;
import com.transportplatform.tms.features.ride.domain.RideRepository;
import com.transportplatform.tms.features.ride.domain.RideStatus;
import com.transportplatform.tms.features.rideevent.application.RideEventService;
import com.transportplatform.tms.features.rider.domain.Guardian;
import com.transportplatform.tms.features.rider.domain.Rider;
import com.transportplatform.tms.features.rider.domain.RiderGuardian;
import com.transportplatform.tms.features.rider.domain.RiderGuardianRepository;
import com.transportplatform.tms.features.rider.domain.RiderGuardianStatus;
import com.transportplatform.tms.features.riderguardianportal.api.request.RiderGuardianPortalProfileUpdateRequest;
import com.transportplatform.tms.features.riderguardianportal.api.request.RiderGuardianPortalRideCreateRequest;
import com.transportplatform.tms.features.riderguardianportal.api.response.RiderGuardianPortalDashboardResponse;
import com.transportplatform.tms.features.riderguardianportal.api.response.RiderGuardianPortalLinkedRiderResponse;
import com.transportplatform.tms.features.riderguardianportal.api.response.RiderGuardianPortalProfileResponse;
import com.transportplatform.tms.features.riderguardianportal.api.response.RiderGuardianPortalRideDetailResponse;

@Service
public class RiderGuardianPortalService {
    @org.springframework.beans.factory.annotation.Autowired private com.transportplatform.tms.common.security.CurrentAuthenticatedUserService mutationUsers;
    @org.springframework.beans.factory.annotation.Autowired private com.transportplatform.tms.features.tenant.domain.TenantRepository mutationTenants;
    @org.springframework.beans.factory.annotation.Autowired private com.transportplatform.tms.features.route.application.AutomaticRouteCompletionService routeCompletion;
    @org.springframework.beans.factory.annotation.Autowired
    private com.transportplatform.tms.features.billing.application.PortalInvoiceTotals portalTotals;
    @org.springframework.beans.factory.annotation.Autowired
    private com.transportplatform.tms.features.settings.application.TenantServiceConfigurationService
            serviceConfiguration;

    private static final Set<RideStatus> UPCOMING_RIDE_STATUSES = Set.of(
            RideStatus.REQUESTED,
            RideStatus.PENDING_REVIEW,
            RideStatus.SCHEDULED,
            RideStatus.ASSIGNED,
            RideStatus.DRIVER_EN_ROUTE,
            RideStatus.ARRIVED,
            RideStatus.PICKED_UP,
            RideStatus.DROPPED_OFF);

    private final RiderGuardianPortalAccessService accessService;
    private final RideRepository rideRepository;
    private final InvoiceRepository invoiceRepository;
    private final PaymentRepository paymentRepository;
    private final NotificationRepository notificationRepository;
    private final DriverLocationSnapshotRepository driverLocationSnapshotRepository;
    private final DriverLocationSnapshotMapper driverLocationSnapshotMapper;
    private final InvoiceMapper invoiceMapper;
    private final PaymentMapper paymentMapper;
    private final InvoiceFinancialService invoiceFinancialService;
    private final AuditLogService auditLogService;
    private final RideReferenceValidationService rideReferenceValidationService;
    private final RideMapper rideMapper;
    private final RideCodeGenerator rideCodeGenerator;
    private final RideEventService rideEventService;
    private final NotificationEventService notificationEventService;
    private final RiderGuardianRepository riderGuardianRepository;
    private final Clock clock;
    private final TenantTimeService tenantTime;

    public RiderGuardianPortalService(RiderGuardianPortalAccessService accessService,
            RideRepository rideRepository,
            InvoiceRepository invoiceRepository,
            PaymentRepository paymentRepository,
            NotificationRepository notificationRepository,
            DriverLocationSnapshotRepository driverLocationSnapshotRepository,
            DriverLocationSnapshotMapper driverLocationSnapshotMapper,
            InvoiceMapper invoiceMapper,
            PaymentMapper paymentMapper,
            InvoiceFinancialService invoiceFinancialService,
            AuditLogService auditLogService,
            RideReferenceValidationService rideReferenceValidationService,
            RideMapper rideMapper,
            RideCodeGenerator rideCodeGenerator,
            RideEventService rideEventService,
            NotificationEventService notificationEventService,
            RiderGuardianRepository riderGuardianRepository,
            Clock clock,
            TenantTimeService tenantTime) {
        this.accessService = accessService;
        this.rideRepository = rideRepository;
        this.invoiceRepository = invoiceRepository;
        this.paymentRepository = paymentRepository;
        this.notificationRepository = notificationRepository;
        this.driverLocationSnapshotRepository = driverLocationSnapshotRepository;
        this.driverLocationSnapshotMapper = driverLocationSnapshotMapper;
        this.invoiceMapper = invoiceMapper;
        this.paymentMapper = paymentMapper;
        this.invoiceFinancialService = invoiceFinancialService;
        this.auditLogService = auditLogService;
        this.rideReferenceValidationService = rideReferenceValidationService;
        this.rideMapper = rideMapper;
        this.rideCodeGenerator = rideCodeGenerator;
        this.rideEventService = rideEventService;
        this.notificationEventService = notificationEventService;
        this.riderGuardianRepository = riderGuardianRepository;
        this.clock = clock;
        this.tenantTime = tenantTime;
    }

    @Transactional(readOnly = true)
    public RiderGuardianPortalDashboardResponse getDashboard() {
        var scope = accessService.resolveCurrentScope();
        List<Long> riderIds = scope.linkedRiders().stream().map(Rider::getId).toList();
        LocalDateTime now = tenantTime.now(scope.user().tenantId());
        long upcomingRideCount = rideRepository.count((root, query, builder) -> buildRideScopePredicate(scope, root,
                query, builder, null, null, now, null, riderIds));
        long activeRideCount = rideRepository.count((root, query, builder) -> builder.and(
                buildRideScopePredicate(scope, root, query, builder, null, null, null, null, riderIds),
                root.get("status").in(UPCOMING_RIDE_STATUSES)));
        long activeRecurringScheduleCount = rideRepository.findAll((root, query, builder) -> builder.and(
                buildRideScopePredicate(scope, root, query, builder, null, null, now, null, riderIds),
                builder.isNotNull(root.get("recurrenceSchedule")))).stream()
                .map(ride -> ride.getRecurrenceSchedule() == null ? null : ride.getRecurrenceSchedule().getId())
                .filter(java.util.Objects::nonNull)
                .distinct()
                .count();
        var totals = portalTotals.calculate(scope.user().tenantId(), scope.rider() == null ? null : scope.rider().getId(), scope.guardian() == null ? null : scope.guardian().getId(), scope.billingRiderIds(), null);
        long openInvoiceCount = totals.count();
        BigDecimal outstandingBalance = totals.singleCurrencyBalance();
        long unreadNotifications = notificationRepository.countByTenantIdAndRecipientUserIdAndReadStatusAndStatus(
                scope.user().tenantId(),
                scope.user().id(),
                NotificationReadStatus.UNREAD,
                NotificationStatus.ACTIVE);
        return new RiderGuardianPortalDashboardResponse(
                scope.scopeType().name(),
                scope.linkedRiders().size(),
                upcomingRideCount,
                activeRideCount,
                activeRecurringScheduleCount,
                openInvoiceCount,
                outstandingBalance,
                unreadNotifications,
                totals.balances());
    }

    @Transactional(readOnly = true)
    public RiderGuardianPortalProfileResponse getProfile() {
        return toProfileResponse(accessService.resolveCurrentScope());
    }

    @Transactional
    public RiderGuardianPortalProfileResponse updateProfile(RiderGuardianPortalProfileUpdateRequest request) {
        var scope = accessService.resolveCurrentScope();
        if (scope.scopeType() == PortalSubjectType.RIDER) {
            Rider rider = scope.rider();
            Object oldSnapshot = snapshotRider(rider);
            rider.setEmail(trimToNull(request.email()));
            rider.setPrimaryPhone(requirePhone(request.phone()));
            rider.setAlternatePhone(trimToNull(request.alternatePhone()));
            rider.setHomeAddressLine1(trimToNull(request.addressLine1()));
            rider.setHomeAddressLine2(trimToNull(request.addressLine2()));
            rider.setCity(trimToNull(request.city()));
            rider.setState(trimToNull(request.state()));
            rider.setZipCode(trimToNull(request.zipCode()));
            rider.setCountry(trimToNull(request.country()));
            rider.setDefaultPickupAddress(trimToNull(request.defaultPickupAddress()));
            rider.setDefaultDropoffAddress(trimToNull(request.defaultDropoffAddress()));
            rider.setPickupNotes(trimToNull(request.pickupNotes()));
            rider.setDropoffNotes(trimToNull(request.dropoffNotes()));
            rider.setSpecialInstructions(trimToNull(request.specialInstructions()));
            rider.setEmergencyContactName(trimToNull(request.emergencyContactName()));
            rider.setEmergencyContactPhone(trimToNull(request.emergencyContactPhone()));
            rider.setEmergencyContactRelationship(trimToNull(request.emergencyContactRelationship()));
            rider.setNotes(trimToNull(request.notes()));
            serviceConfiguration.validateRiderInformation(scope.user().tenantId(), rider);
            recordAudit(scope.user().tenantId(), "RIDER_PORTAL", "PROFILE_UPDATED", "RIDER", rider.getId().toString(),
                    "Rider portal profile updated.", oldSnapshot, snapshotRider(rider));
        } else {
            Guardian guardian = scope.guardian();
            Object oldSnapshot = snapshotGuardian(guardian);
            guardian.setEmail(trimToNull(request.email()));
            guardian.setPhone(requirePhone(request.phone()));
            guardian.setAlternatePhone(trimToNull(request.alternatePhone()));
            guardian.setAddressLine1(trimToNull(request.addressLine1()));
            guardian.setAddressLine2(trimToNull(request.addressLine2()));
            guardian.setCity(trimToNull(request.city()));
            guardian.setState(trimToNull(request.state()));
            guardian.setZipCode(trimToNull(request.zipCode()));
            guardian.setCountry(trimToNull(request.country()));
            guardian.setPreferredCommunicationMethod(request.preferredCommunicationMethod());
            guardian.setNotes(trimToNull(request.notes()));
            recordAudit(scope.user().tenantId(), "RIDER_PORTAL", "PROFILE_UPDATED", "GUARDIAN",
                    guardian.getId().toString(),
                    "Guardian portal profile updated.", oldSnapshot, snapshotGuardian(guardian));
        }
        return toProfileResponse(scope);
    }

    @Transactional(readOnly = true)
    public List<RiderGuardianPortalLinkedRiderResponse> getLinkedRiders() {
        var scope = accessService.resolveCurrentScope();
        if (scope.scopeType() == PortalSubjectType.RIDER) {
            Rider rider = scope.rider();
            RiderGuardian link = scope.links().stream().findFirst().orElse(null);
            return List.of(new RiderGuardianPortalLinkedRiderResponse(
                    rider.getId(),
                    rider.getRiderCode(),
                    displayName(rider.getFirstName(), rider.getLastName()),
                    link == null ? null : link.getRelationshipType().name(),
                    link != null && link.isPrimaryGuardian(),
                    link != null && link.isAuthorizedForPickup(),
                    link != null && link.isBillingContact(),
                    rider.getStatus().name(),
                    rider.isWheelchairRequired(),
                    rider.isEscortRequired()));
        }
        return scope.links().stream().map(link -> new RiderGuardianPortalLinkedRiderResponse(
                link.getRider().getId(),
                link.getRider().getRiderCode(),
                displayName(link.getRider().getFirstName(), link.getRider().getLastName()),
                link.getRelationshipType().name(),
                link.isPrimaryGuardian(),
                link.isAuthorizedForPickup(),
                link.isBillingContact(),
                link.getRider().getStatus().name(),
                link.getRider().isWheelchairRequired(),
                link.getRider().isEscortRequired())).toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<PortalRideSummaryResponse> searchRides(String keyword,
            RideStatus status,
            LocalDate fromDate,
            LocalDate toDate,
            int page,
            int size,
            String sortBy,
            Sort.Direction sortDirection) {
        return searchRides(keyword,status,fromDate,toDate,page,size,sortBy,sortDirection,null);
    }

    @Transactional(readOnly = true)
    public PageResponse<PortalRideSummaryResponse> searchRides(String keyword, RideStatus status,
            LocalDate fromDate, LocalDate toDate, int page, int size, String sortBy, Sort.Direction sortDirection,
            com.transportplatform.tms.features.riderguardianportal.api.PortalTripView view) {
        var scope = accessService.resolveCurrentScope();
        List<Long> riderIds = scope.linkedRiders().stream().map(Rider::getId).toList();
        LocalDateTime fromDateTime = fromDate == null ? null : fromDate.atStartOfDay();
        LocalDateTime toDateTime = toDate == null ? null : LocalDateTime.of(toDate, LocalTime.MAX);
        Sort.Direction resolvedSortDirection = Objects.requireNonNullElse(sortDirection, Sort.Direction.ASC);
        var pageable = PageRequest.of(page, size, Sort.by(resolvedSortDirection, resolveRideSortField(sortBy)).and(Sort.by(resolvedSortDirection, "id")));
        if (scope.scopeType() == PortalSubjectType.GUARDIAN && riderIds.isEmpty()) {
            return PageResponse.from(org.springframework.data.domain.Page.<PortalRideSummaryResponse>empty(pageable));
        }
        var result = rideRepository.findAll((root, query, builder) -> {
            var scoped = buildRideScopePredicate(
                scope,
                root,
                query,
                builder,
                keyword,
                status,
                fromDateTime,
                toDateTime,
                riderIds);
            if (view == null) return scoped;
            var finished = root.get("status").in(java.util.Set.of(RideStatus.COMPLETED, RideStatus.CANCELLED,
                    RideStatus.MISSED, RideStatus.FAILED, RideStatus.RIDER_NO_SHOW));
            return builder.and(scoped, view == com.transportplatform.tms.features.riderguardianportal.api.PortalTripView.HISTORY
                    ? finished : builder.not(finished));
        }, pageable);
        return PageResponse.from(result.map(this::toRideSummary));
    }

    public record SavedLocation(String addressLine1,String city,String state,String zipCode,String country) {}
    @Transactional(readOnly = true)
    public java.util.List<SavedLocation> savedLocations(Long requestedRiderId) {
        var scope=accessService.resolveCurrentScope();
        Long riderId=resolveRequestedRiderId(scope,requestedRiderId);
        var rides=rideRepository.findAll((root,query,cb)->cb.and(
            cb.equal(root.get("tenantId"),scope.user().tenantId()),cb.equal(root.get("rider").get("id"),riderId)),
            org.springframework.data.domain.PageRequest.of(0,50,org.springframework.data.domain.Sort.by(org.springframework.data.domain.Sort.Direction.DESC,"scheduledPickupAt")));
        return rides.getContent().stream().flatMap(ride->java.util.stream.Stream.of(
            new SavedLocation(ride.getPickupAddressLine1(),ride.getPickupCity(),ride.getPickupState(),ride.getPickupZipCode(),ride.getPickupCountry()),
            new SavedLocation(ride.getDropoffAddressLine1(),ride.getDropoffCity(),ride.getDropoffState(),ride.getDropoffZipCode(),ride.getDropoffCountry())))
            .distinct().toList();
    }

    @Transactional(readOnly = true)
    public RiderGuardianPortalRideDetailResponse getRide(Long rideId) {
        var scope = accessService.resolveCurrentScope();
        Ride ride = rideRepository.findByIdAndTenantId(rideId, scope.user().tenantId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Ride not found for the current portal scope."));
        if (!canAccessRide(scope, ride)) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "The current rider or guardian portal account cannot access this ride.");
        }
        return toRideDetail(ride);
    }

    @Transactional
    public RiderGuardianPortalRideDetailResponse createRide(RiderGuardianPortalRideCreateRequest request) {
        var scope = accessService.resolveCurrentScope();
        boolean guardianBooking = scope.scopeType() == PortalSubjectType.GUARDIAN;
        serviceConfiguration.requireBookingAllowed(scope.user().tenantId(), guardianBooking);

        Rider rider;
        Long guardianId;
        if (guardianBooking) {
            if (request.riderId() == null) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST,
                        "Select a linked rider for this booking.");
            }
            rider = scope.linkedRiders().stream()
                    .filter(linked -> linked.getId().equals(request.riderId()))
                    .findFirst()
                    .orElseThrow(() -> new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                            "The selected rider is not linked to this guardian account."));
            guardianId = scope.guardian().getId();
            if (request.guardianId() != null && !request.guardianId().equals(guardianId)) {
                throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                        "A guardian can only book rides using their own linked account.");
            }
        } else {
            rider = scope.rider();
            if (request.riderId() != null && !request.riderId().equals(rider.getId())) {
                throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                        "A rider can only book rides for their own profile.");
            }
            guardianId = request.guardianId();
            if (guardianId != null && scope.links().stream()
                    .noneMatch(link -> link.getGuardian().getId().equals(guardianId)
                            && link.isAuthorizedForPickup())) {
                throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                        "The selected guardian is not authorized for this rider.");
            }
        }

        mutationTenants.lockForDispatch(scope.user().tenantId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Tenant was not found."));
        var references = rideReferenceValidationService.resolve(
                scope.user().tenantId(), rider.getId(), guardianId, null, null, null);
        Ride ride = new Ride();
        ride.setTenantId(scope.user().tenantId());
        ride.setRideNumber(rideCodeGenerator.generate(ride.getTenantId()));
        ride.setStatus(RideStatus.REQUESTED);
        RideUpsertRequest rideRequest = toUpsertRequest(request, rider.getId(), guardianId);
        rideMapper.applyPortal(ride, rideRequest, references);
        Ride saved = rideRepository.save(ride);
        rideRepository.flush();
        rideEventService.recordRideCreated(saved, "Ride requested from the rider or guardian portal.");
        recordAudit(saved.getTenantId(), "RIDER_PORTAL", "RIDE_REQUESTED", "RIDE",
                saved.getId().toString(), "Ride " + saved.getRideNumber() + " was requested from the portal.",
                null, snapshotRide(saved));
        return toRideDetail(saved);
    }

    @Transactional(readOnly = true)
    public List<DriverLocationSnapshotResponse> getRideLocationHistory(Long rideId) {
        var scope = accessService.resolveCurrentScope();
        Ride ride = rideRepository.findByIdAndTenantId(rideId, scope.user().tenantId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Ride not found for the current portal scope."));
        if (!canAccessRide(scope, ride)) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "The current rider or guardian portal account cannot access this ride.");
        }
        if (ride.getDriverId() == null || !Set.of(RideStatus.DRIVER_EN_ROUTE, RideStatus.ARRIVED, RideStatus.PICKED_UP).contains(ride.getStatus())) return List.of();
        return driverLocationSnapshotRepository.findTop1000ByTenantIdAndRide_IdAndDriver_IdOrderByCapturedAtDescIdDesc(
                ride.getTenantId(), ride.getId(), ride.getDriverId()).stream().map(driverLocationSnapshotMapper::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public DriverLocationSnapshotResponse getRideLocationSnapshot(Long rideId) {
        var scope = accessService.resolveCurrentScope();
        Ride ride = rideRepository.findByIdAndTenantId(rideId, scope.user().tenantId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                        "Ride not found for the current portal scope."));
        if (!canAccessRide(scope, ride)) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "The current rider or guardian portal account cannot access this ride.");
        }
        if (ride.getDriverId() == null || !Set.of(RideStatus.DRIVER_EN_ROUTE, RideStatus.ARRIVED, RideStatus.PICKED_UP).contains(ride.getStatus())) {
            return null;
        }
        return driverLocationSnapshotRepository
                .findTopByTenantIdAndRide_IdAndDriver_IdOrderByCapturedAtDescIdDesc(ride.getTenantId(), ride.getId(), ride.getDriverId())
                .map(driverLocationSnapshotMapper::toResponse)
                .orElse(null);
    }

            @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
            public RiderGuardianPortalRideDetailResponse cancelRide(Long rideId, CancelRideRequest request) {
            mutationTenants.lockForDispatch(mutationUsers.requireCurrentUser().tenantId()).orElseThrow();
            var scope = accessService.resolveCurrentScope();
                requireRiderScopeForMutation(scope, "Contact the transport provider to change or cancel a guardian booking.");
            Ride ride = rideRepository.findByIdAndTenantId(rideId, scope.user().tenantId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND,
                    "Ride not found for the current portal scope."));
            if (!canAccessRide(scope, ride)) {
                throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "The current rider or guardian portal account cannot access this ride.");
            }
            RideStatusWorkflow.ensureCanCancel(ride.getStatus());
            RideStatus previousStatus = ride.getStatus();
            Object oldSnapshot = snapshotRide(ride);
            ride.setStatus(RideStatus.CANCELLED);
            ride.setCancellationReason(request.reason().trim());
            ride.setCancelledAt(Instant.now(clock));
            ride.setCancelledBy(scope.user().displayName());
            Ride saved = rideRepository.save(ride);
            rideEventService.recordStatusChanged(saved, previousStatus, RideStatus.CANCELLED, request.reason().trim());
            recordAudit(saved.getTenantId(), "RIDER_PORTAL", "RIDE_CANCELLED", "RIDE", saved.getId().toString(),
                "Ride " + saved.getRideNumber() + " was cancelled via rider portal.", oldSnapshot,
                snapshotRide(saved));
            notificationEventService.publishRideStatusChanged(saved, previousStatus, saved.getStatus());
            routeCompletion.afterTripChanged(saved);
            return toRideDetail(saved);
            }

    @Transactional(readOnly = true)
    public PageResponse<InvoiceSummaryResponse> searchInvoices(String keyword,
            InvoiceStatus status,
            int page,
            int size,
            String sortBy,
            Sort.Direction sortDirection) {
        return loadScopedInvoices(accessService.resolveCurrentScope(), keyword, status, page, size, sortBy,
                sortDirection);
    }

    @Transactional(readOnly = true)
    public PageResponse<PaymentSummaryResponse> searchPayments(String keyword,
            PaymentStatus status,
            int page,
            int size,
            String sortBy,
            Sort.Direction sortDirection) {
        var scope = accessService.resolveCurrentScope();
        Sort.Direction resolvedSortDirection = Objects.requireNonNullElse(sortDirection, Sort.Direction.DESC);
        var pageable = PageRequest.of(page, size, Sort.by(resolvedSortDirection, resolvePaymentSortField(sortBy)));
        LocalDate today = tenantTime.today(scope.user().tenantId());
        var result = paymentRepository.findAll((root, query, builder) -> {
            var predicate = PaymentSpecifications.search(scope.user().tenantId(), keyword, status, null, null, null)
                    .toPredicate(root, query, builder);
            var invoiceJoin = root.join("invoice");
            if (scope.scopeType() == PortalSubjectType.RIDER) {
                predicate = builder.and(predicate, builder.equal(invoiceJoin.get("riderId"), scope.rider().getId()));
            } else {
                List<Long> riderIds = scope.billingRiderIds();
                predicate = builder.and(predicate, builder.or(
                        builder.equal(invoiceJoin.get("guardianId"), scope.guardian().getId()),
                        riderIds.isEmpty() ? builder.disjunction() : invoiceJoin.get("riderId").in(riderIds)));
            }
            return predicate;
        }, pageable);
        return PageResponse.from(result.map(payment -> paymentMapper.toSummary(
                payment,
                InvoiceStatusWorkflow.resolveEffectiveStatus(payment.getInvoice(), today))));
    }

    private PageResponse<InvoiceSummaryResponse> loadScopedInvoices(
            RiderGuardianPortalAccessService.ResolvedRiderGuardianScope scope,
            String keyword,
            InvoiceStatus status,
            int page,
            int size,
            String sortBy,
            Sort.Direction sortDirection) {
        LocalDate today = tenantTime.today(scope.user().tenantId());
        Sort.Direction resolvedSortDirection = Objects.requireNonNullElse(sortDirection, Sort.Direction.DESC);
        var pageable = PageRequest.of(page, size, Sort.by(resolvedSortDirection, resolveInvoiceSortField(sortBy)));
        var result = invoiceRepository.findAll((root, query, builder) -> {
            var predicate = InvoiceSpecifications
                    .search(scope.user().tenantId(), keyword, status, null, null, null, null, null, today)
                    .toPredicate(root, query, builder);
            if (scope.scopeType() == PortalSubjectType.RIDER) {
                predicate = builder.and(predicate, builder.equal(root.get("riderId"), scope.rider().getId()));
            } else {
                List<Long> riderIds = scope.billingRiderIds();
                predicate = builder.and(predicate, builder.or(
                        builder.equal(root.get("guardianId"), scope.guardian().getId()),
                        riderIds.isEmpty() ? builder.disjunction() : root.get("riderId").in(riderIds)));
            }
            return predicate;
        }, pageable);
        return PageResponse.from(result.map(invoice -> toInvoiceSummary(invoice, today)));
    }

    private jakarta.persistence.criteria.Predicate buildRideScopePredicate(
            RiderGuardianPortalAccessService.ResolvedRiderGuardianScope scope,
            jakarta.persistence.criteria.Root<Ride> root,
            jakarta.persistence.criteria.CriteriaQuery<?> query,
            jakarta.persistence.criteria.CriteriaBuilder builder,
            String keyword,
            RideStatus status,
            LocalDateTime fromDateTime,
            LocalDateTime toDateTime,
            List<Long> riderIds) {
        query.distinct(true);
        var predicate = builder.equal(root.get("tenantId"), scope.user().tenantId());
        if (scope.scopeType() == PortalSubjectType.RIDER) {
            predicate = builder.and(predicate, builder.equal(root.get("rider").get("id"), scope.rider().getId()));
        } else {
            predicate = builder.and(predicate, riderIds.isEmpty() ? builder.disjunction()
                    : root.get("rider").get("id").in(riderIds));
        }
        if (keyword != null && !keyword.isBlank()) {
            String pattern = "%" + keyword.trim().toLowerCase() + "%";
            predicate = builder.and(predicate, builder.or(
                    builder.like(builder.lower(root.get("rideNumber")), pattern),
                    builder.like(builder.lower(root.get("rider").get("firstName")), pattern),
                    builder.like(builder.lower(root.get("rider").get("lastName")), pattern),
                    builder.like(builder.lower(root.get("organization").get("name")), pattern)));
        }
        if (status != null) {
            predicate = builder.and(predicate, builder.equal(root.get("status"), status));
        }
        if (fromDateTime != null) {
            predicate = builder.and(predicate,
                    builder.greaterThanOrEqualTo(root.get("scheduledPickupAt"), fromDateTime));
        }
        if (toDateTime != null) {
            predicate = builder.and(predicate, builder.lessThanOrEqualTo(root.get("scheduledPickupAt"), toDateTime));
        }
        return predicate;
    }

    private RiderGuardianPortalProfileResponse toProfileResponse(
            RiderGuardianPortalAccessService.ResolvedRiderGuardianScope scope) {
        if (scope.scopeType() == PortalSubjectType.RIDER) {
            Rider rider = scope.rider();
            return new RiderGuardianPortalProfileResponse(
                    "RIDER",
                    rider.getId(),
                    rider.getRiderCode(),
                    rider.getFirstName(),
                    rider.getLastName(),
                    rider.getEmail(),
                    rider.getPrimaryPhone(),
                    rider.getAlternatePhone(),
                    rider.getHomeAddressLine1(),
                    rider.getHomeAddressLine2(),
                    rider.getCity(),
                    rider.getState(),
                    rider.getZipCode(),
                    rider.getCountry(),
                    rider.getDefaultPickupAddress(),
                    rider.getDefaultDropoffAddress(),
                    rider.getPickupNotes(),
                    rider.getDropoffNotes(),
                    rider.getSpecialInstructions(),
                    rider.getEmergencyContactName(),
                    rider.getEmergencyContactPhone(),
                    rider.getEmergencyContactRelationship(),
                    null,
                    rider.getNotes(),
                    rider.getStatus().name(),
                    rider.getUpdatedAt());
        }
        Guardian guardian = scope.guardian();
        return new RiderGuardianPortalProfileResponse(
                "GUARDIAN",
                guardian.getId(),
                null,
                guardian.getFirstName(),
                guardian.getLastName(),
                guardian.getEmail(),
                guardian.getPhone(),
                guardian.getAlternatePhone(),
                guardian.getAddressLine1(),
                guardian.getAddressLine2(),
                guardian.getCity(),
                guardian.getState(),
                guardian.getZipCode(),
                guardian.getCountry(),
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                guardian.getPreferredCommunicationMethod() == null ? null
                        : guardian.getPreferredCommunicationMethod().name(),
                guardian.getNotes(),
                guardian.getStatus().name(),
                guardian.getUpdatedAt());
    }

    private PortalRideSummaryResponse toRideSummary(Ride ride) {
        return new PortalRideSummaryResponse(
                ride.getId(),
                ride.getRideNumber(),
                ride.getStatus(),
                ride.getServiceType(),
                ride.getTripType(),
                ride.getScheduledPickupAt(),
                ride.getScheduledDropoffAt(),
                displayName(ride.getRider().getFirstName(), ride.getRider().getLastName()),
                ride.getGuardian() == null ? null
                        : displayName(ride.getGuardian().getFirstName(), ride.getGuardian().getLastName()),
                ride.getOrganization() == null ? null : ride.getOrganization().getName(),
                address(ride.getPickupAddressLine1(), ride.getPickupAddressLine2(), ride.getPickupCity(),
                        ride.getPickupState(), ride.getPickupZipCode()),
                address(ride.getDropoffAddressLine1(), ride.getDropoffAddressLine2(), ride.getDropoffCity(),
                        ride.getDropoffState(), ride.getDropoffZipCode()),
                ride.getRouteId(),
                ride.getRecurrenceSchedule() == null ? null : ride.getRecurrenceSchedule().getId());
    }

    @org.springframework.beans.factory.annotation.Autowired
    private com.transportplatform.tms.features.driver.domain.DriverRepository tripDriverRepository;

    private RiderGuardianPortalRideDetailResponse toRideDetail(Ride ride) {
        var driver = ride.getDriverId() == null ? null : tripDriverRepository
                .findByIdAndTenantId(ride.getDriverId(), ride.getTenantId()).orElse(null);
        return new RiderGuardianPortalRideDetailResponse(
                ride.getId(),
                ride.getRideNumber(),
                ride.getStatus(),
                ride.getServiceType(),
                ride.getTripType(),
                ride.getScheduledPickupAt(),
                ride.getScheduledDropoffAt(),
                displayName(ride.getRider().getFirstName(), ride.getRider().getLastName()),
                ride.getGuardian() == null ? null
                        : displayName(ride.getGuardian().getFirstName(), ride.getGuardian().getLastName()),
                ride.getOrganization() == null ? null : ride.getOrganization().getName(),
                address(ride.getPickupAddressLine1(), ride.getPickupAddressLine2(), ride.getPickupCity(),
                        ride.getPickupState(), ride.getPickupZipCode()),
                address(ride.getDropoffAddressLine1(), ride.getDropoffAddressLine2(), ride.getDropoffCity(),
                        ride.getDropoffState(), ride.getDropoffZipCode()),
                ride.getRouteId(),
                ride.getRecurrenceSchedule() == null ? null : ride.getRecurrenceSchedule().getId(),
                ride.getRecurrenceSchedule() != null, ride.getLinkedRideId(), ride.getJourneyLeg(),
                driver == null ? null : displayName(driver.getFirstName(), driver.getLastName()),
                driver == null ? null : driver.getPhone());
    }

    private boolean canAccessRide(RiderGuardianPortalAccessService.ResolvedRiderGuardianScope scope, Ride ride) {
        if (scope.scopeType() == PortalSubjectType.RIDER) {
            return ride.getRider() != null && ride.getRider().getId().equals(scope.rider().getId());
        }
        List<Long> riderIds = scope.linkedRiders().stream().map(Rider::getId).toList();
        return ride.getRider() != null && riderIds.contains(ride.getRider().getId());
    }

    private InvoiceSummaryResponse toInvoiceSummary(Invoice invoice, LocalDate today) {
        return invoiceMapper.toSummary(
                invoice,
                InvoiceStatusWorkflow.resolveEffectiveStatus(invoice, today),
                invoiceFinancialService.resolveDaysPastDue(invoice, today),
                invoiceFinancialService.resolveAgingBucket(invoice, today));
    }

    private RideUpsertRequest toUpsertRequest(RiderGuardianPortalRideCreateRequest request,
            Long riderId,
            Long guardianId) {
        return new RideUpsertRequest(
                riderId,
                guardianId,
                null,
                null,
                null,
                request.serviceType(),
                request.tripType(),
                request.pickupAddressLine1(),
                request.pickupAddressLine2(),
                request.pickupCity(),
                request.pickupState(),
                request.pickupZipCode(),
                request.pickupCountry(),
                request.dropoffAddressLine1(),
                request.dropoffAddressLine2(),
                request.dropoffCity(),
                request.dropoffState(),
                request.dropoffZipCode(),
                request.dropoffCountry(),
                request.scheduledPickupAt(),
                request.scheduledDropoffAt(),
                request.returnPickupAt(),
                request.returnDropoffAt(),
                request.wheelchairRequired(),
                request.escortRequired(),
                request.companionCount(),
                request.specialInstructions(),
                null,
                null,
                null,
                null,
                RideStatus.REQUESTED,
                request.tripPurpose(),
                request.fundingSource());
    }

    private Long resolveRequestedRiderId(RiderGuardianPortalAccessService.ResolvedRiderGuardianScope scope,
            Long requestedRiderId) {
        if (scope.scopeType() == PortalSubjectType.RIDER) {
            if (requestedRiderId != null && !requestedRiderId.equals(scope.rider().getId())) {
                throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                        "Rider portal users can only create rides for their own rider profile.");
            }
            return scope.rider().getId();
        }
        if (scope.linkedRiders().isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST,
                    "No linked riders are available for ride creation.");
        }
        if (requestedRiderId == null) {
            if (scope.linkedRiders().size() == 1) {
                return scope.linkedRiders().get(0).getId();
            }
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST,
                    "riderId is required when multiple riders are linked to the guardian account.");
        }
        boolean linked = scope.linkedRiders().stream().anyMatch(rider -> rider.getId().equals(requestedRiderId));
        if (!linked) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                    "Guardians can only create rides for riders linked to their account.");
        }
        return requestedRiderId;
    }

    private Long resolveRequestedGuardianId(RiderGuardianPortalAccessService.ResolvedRiderGuardianScope scope,
            Long riderId,
            Long requestedGuardianId) {
        if (scope.scopeType() == PortalSubjectType.GUARDIAN) {
            if (requestedGuardianId != null && !requestedGuardianId.equals(scope.guardian().getId())) {
                throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                        "Guardian portal users can only create rides using their own guardian scope.");
            }
            return scope.guardian().getId();
        }
        if (requestedGuardianId != null) {
            boolean linked = scope.links().stream()
                    .filter(link -> link.getStatus() == RiderGuardianStatus.ACTIVE)
                    .anyMatch(link -> link.getGuardian().getId().equals(requestedGuardianId));
            if (!linked) {
                throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN,
                        "The selected guardian is not linked to this rider.");
            }
            return requestedGuardianId;
        }
        return riderGuardianRepository
                .findByTenantIdAndRider_IdAndPrimaryGuardianTrueAndStatus(
                        scope.user().tenantId(),
                        riderId,
                        RiderGuardianStatus.ACTIVE)
                .filter(RiderGuardian::isAuthorizedForPickup)
                .map(link -> link.getGuardian().getId())
                .orElse(null);
    }

    private void validateRideBusinessRules(Ride ride) {
        if (ride.getScheduledDropoffAt() != null
                && ride.getScheduledDropoffAt().isBefore(ride.getScheduledPickupAt())) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST,
                    "Scheduled dropoff time cannot be earlier than scheduled pickup time.");
        }
        if (ride.getTripType() == com.transportplatform.tms.features.ride.domain.RideTripType.ONE_WAY) {
            if (ride.getReturnPickupAt() != null || ride.getReturnDropoffAt() != null) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST,
                        "Return trip times can only be provided for round-trip rides.");
            }
        } else {
            if (ride.getReturnPickupAt() == null || ride.getReturnDropoffAt() == null) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST,
                        "Return pickup and return dropoff times are required for round-trip rides.");
            }
            if (ride.getScheduledDropoffAt() != null
                    && ride.getReturnPickupAt().isBefore(ride.getScheduledDropoffAt())) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST,
                        "Return pickup time cannot be earlier than scheduled dropoff time.");
            }
            if (ride.getReturnDropoffAt().isBefore(ride.getReturnPickupAt())) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST,
                        "Return dropoff time cannot be earlier than return pickup time.");
            }
        }
        if (ride.getCompanionCount() < 0) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST,
                    "Companion count cannot be negative.");
        }
    }

    private Object snapshotRide(Ride ride) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("id", ride.getId());
        values.put("rideNumber", ride.getRideNumber());
        values.put("riderId", ride.getRider() == null ? null : ride.getRider().getId());
        values.put("guardianId", ride.getGuardian() == null ? null : ride.getGuardian().getId());
        values.put("status", ride.getStatus() == null ? null : ride.getStatus().name());
        values.put("scheduledPickupAt", ride.getScheduledPickupAt());
        values.put("scheduledDropoffAt", ride.getScheduledDropoffAt());
        values.put("returnPickupAt", ride.getReturnPickupAt());
        values.put("returnDropoffAt", ride.getReturnDropoffAt());
        values.put("cancellationReason", ride.getCancellationReason());
        return values;
    }

    private void requireRiderScopeForMutation(
            RiderGuardianPortalAccessService.ResolvedRiderGuardianScope scope,
            String message) {
        if (scope.scopeType() != PortalSubjectType.RIDER) {
            throw new ApiException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, message);
        }
    }

    private void recordAudit(String tenantId,
            String module,
            String action,
            String entityType,
            String entityId,
            String summary,
            Object oldValue,
            Object newValue) {
        auditLogService.record(
                new AuditLogCommand(null, tenantId, module, action, entityType, entityId, summary, oldValue, newValue));
    }

    private Object snapshotRider(Rider rider) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("email", rider.getEmail());
        values.put("primaryPhone", rider.getPrimaryPhone());
        values.put("alternatePhone", rider.getAlternatePhone());
        values.put("homeAddressLine1", rider.getHomeAddressLine1());
        values.put("homeAddressLine2", rider.getHomeAddressLine2());
        values.put("city", rider.getCity());
        values.put("state", rider.getState());
        values.put("zipCode", rider.getZipCode());
        values.put("country", rider.getCountry());
        values.put("defaultPickupAddress", rider.getDefaultPickupAddress());
        values.put("defaultDropoffAddress", rider.getDefaultDropoffAddress());
        values.put("pickupNotes", rider.getPickupNotes());
        values.put("dropoffNotes", rider.getDropoffNotes());
        values.put("specialInstructions", rider.getSpecialInstructions());
        values.put("emergencyContactName", rider.getEmergencyContactName());
        values.put("emergencyContactPhone", rider.getEmergencyContactPhone());
        values.put("emergencyContactRelationship", rider.getEmergencyContactRelationship());
        values.put("notes", rider.getNotes());
        return values;
    }

    private Object snapshotGuardian(Guardian guardian) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("email", guardian.getEmail());
        values.put("phone", guardian.getPhone());
        values.put("alternatePhone", guardian.getAlternatePhone());
        values.put("addressLine1", guardian.getAddressLine1());
        values.put("addressLine2", guardian.getAddressLine2());
        values.put("city", guardian.getCity());
        values.put("state", guardian.getState());
        values.put("zipCode", guardian.getZipCode());
        values.put("country", guardian.getCountry());
        values.put("preferredCommunicationMethod", guardian.getPreferredCommunicationMethod() == null ? null
                : guardian.getPreferredCommunicationMethod().name());
        values.put("notes", guardian.getNotes());
        return values;
    }

    private String resolveRideSortField(String sortBy) {
        String resolved = sortBy == null ? "scheduledPickupAt" : sortBy;
        return switch (resolved) {
            case "scheduledPickupAt", "scheduledDropoffAt", "rideNumber", "status", "updatedAt", "createdAt" ->
                resolved;
            default -> "scheduledPickupAt";
        };
    }

    private String resolveInvoiceSortField(String sortBy) {
        String resolved = sortBy == null ? "invoiceDate" : sortBy;
        return switch (resolved) {
            case "invoiceDate", "dueDate", "invoiceNumber", "status", "balanceDue", "updatedAt", "createdAt" ->
                resolved;
            default -> "invoiceDate";
        };
    }

    private String resolvePaymentSortField(String sortBy) {
        String resolved = sortBy == null ? "paymentDate" : sortBy;
        return switch (resolved) {
            case "paymentDate", "paymentNumber", "status", "amount", "updatedAt", "createdAt" -> resolved;
            default -> "paymentDate";
        };
    }

    private String requirePhone(String value) {
        String trimmed = trimToNull(value);
        if (trimmed == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Phone is required.");
        }
        return trimmed;
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private String displayName(String firstName, String lastName) {
        String displayName = ((firstName == null ? "" : firstName.trim()) + " "
                + (lastName == null ? "" : lastName.trim())).trim();
        return displayName.isBlank() ? null : displayName;
    }

    private String address(String line1, String line2, String city, String state, String zipCode) {
        return java.util.stream.Stream
                .of(trimToNull(line1), trimToNull(line2), trimToNull(city), trimToNull(state), trimToNull(zipCode))
                .filter(value -> value != null && !value.isBlank())
                .reduce((left, right) -> left + ", " + right)
                .orElse(null);
    }
}
