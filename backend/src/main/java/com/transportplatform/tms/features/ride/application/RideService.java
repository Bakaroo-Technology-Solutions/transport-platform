package com.transportplatform.tms.features.ride.application;

import com.transportplatform.tms.common.exception.ApiException;
import com.transportplatform.tms.common.exception.ErrorCode;
import com.transportplatform.tms.common.response.PageResponse;
import com.transportplatform.tms.common.security.AuthenticatedUser;
import com.transportplatform.tms.features.audit.application.AuditLogCommand;
import com.transportplatform.tms.features.audit.application.AuditLogService;
import com.transportplatform.tms.features.organization.domain.ServiceType;
import com.transportplatform.tms.features.notification.application.NotificationEventService;
import com.transportplatform.tms.features.ride.api.request.CancelRideRequest;
import com.transportplatform.tms.features.ride.api.request.RideUpsertRequest;
import com.transportplatform.tms.features.ride.api.response.RideResponse;
import com.transportplatform.tms.features.ride.domain.Ride;
import com.transportplatform.tms.features.ride.domain.RideRepository;
import com.transportplatform.tms.features.ride.domain.RideStatus;
import com.transportplatform.tms.features.ride.domain.RideTripType;
import com.transportplatform.tms.features.rideevent.application.RideEventService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RideService {
    @org.springframework.beans.factory.annotation.Autowired private com.transportplatform.tms.features.route.application.AutomaticRouteCompletionService routeCompletion;
    private final com.transportplatform.tms.features.tripevidence.application.TripEvidenceService evidence;
    @org.springframework.beans.factory.annotation.Autowired
    private RideJourneyService journeys;
    @org.springframework.beans.factory.annotation.Autowired
    private com.transportplatform.tms.features.settings.application.TenantServiceConfigurationService
            serviceConfiguration;

    private final com.transportplatform.tms.features.tenant.domain.TenantRepository dispatchTenants;
    private final com.transportplatform.tms.features.dispatch.application.DispatchAssignmentValidationService dispatchValidation;
    private final RideRepository rideRepository;
    private final RideAccessService rideAccessService;
    private final RideReferenceValidationService rideReferenceValidationService;
    private final RideMapper rideMapper;
    private final RideCodeGenerator rideCodeGenerator;
    private final RideEventService rideEventService;
    private final AuditLogService auditLogService;
    private final NotificationEventService notificationEventService;
    private final Clock clock;
    private final com.transportplatform.tms.features.driverearnings.application.DriverEarningsService driverEarningsService;

    public RideService(RideRepository rideRepository,
            RideAccessService rideAccessService,
            RideReferenceValidationService rideReferenceValidationService,
            RideMapper rideMapper,
            RideCodeGenerator rideCodeGenerator,
            RideEventService rideEventService,
            AuditLogService auditLogService,
            NotificationEventService notificationEventService,
            Clock clock, com.transportplatform.tms.features.tenant.domain.TenantRepository dispatchTenants,
            com.transportplatform.tms.features.dispatch.application.DispatchAssignmentValidationService dispatchValidation,
            com.transportplatform.tms.features.driverearnings.application.DriverEarningsService driverEarningsService, com.transportplatform.tms.features.tripevidence.application.TripEvidenceService evidence) {
        this.evidence=evidence;
        this.dispatchTenants=dispatchTenants;this.dispatchValidation=dispatchValidation;this.driverEarningsService=driverEarningsService;
        this.rideRepository = rideRepository;
        this.rideAccessService = rideAccessService;
        this.rideReferenceValidationService = rideReferenceValidationService;
        this.rideMapper = rideMapper;
        this.rideCodeGenerator = rideCodeGenerator;
        this.rideEventService = rideEventService;
        this.auditLogService = auditLogService;
        this.notificationEventService = notificationEventService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<RideResponse> searchCompanyRides(String keyword,
            RideStatus status,
            ServiceType serviceType,
            RideTripType tripType,
            Long riderId,
            Long organizationId,
            Long contractId,
            LocalDate fromDate,
            LocalDate toDate,
            Boolean recurringOnly,
            int page,
            int size,
            String sortBy,
            Sort.Direction sortDirection) {
        String tenantId = rideAccessService.requireCompanyTenantId();
        LocalDateTime fromDateTime = fromDate == null ? null : fromDate.atStartOfDay();
        LocalDateTime toDateTime = toDate == null ? null : LocalDateTime.of(toDate, LocalTime.MAX);
        var pageable = PageRequest.of(page, size, Sort.by(sortDirection, resolveSortField(sortBy)));
        var result = rideRepository.findAll(
                RideSpecifications.search(
                        tenantId,
                        keyword,
                        status,
                        serviceType,
                        tripType,
                        riderId,
                        organizationId,
                        contractId,
                        fromDateTime,
                        toDateTime,
                        recurringOnly),
                pageable);
        return PageResponse.from(result.map(rideMapper::toResponse));
    }

    @Transactional(readOnly = true)
    public PageResponse<RideResponse> searchSubjectRides(String subjectType, Long subjectId, int page, int size) {
        String tenantId = rideAccessService.requireCompanyTenantId();
        if (subjectId == null || subjectId <= 0) throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "A valid subject ID is required.");
        String field = switch (subjectType.toUpperCase(java.util.Locale.ROOT)) {
            case "DRIVER" -> "driverId";
            case "RIDER" -> "rider";
            case "GUARDIAN" -> "guardian";
            default -> throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Unsupported ride history subject.");
        };
        org.springframework.data.jpa.domain.Specification<Ride> spec = (root, query, cb) -> {
            var association = cb.equal(field.endsWith("Id") ? root.get(field) : root.get(field).get("id"), subjectId);
            if ("guardian".equals(field)) {
                var linkedRiders = query.subquery(Long.class);
                var link = linkedRiders.from(com.transportplatform.tms.features.rider.domain.RiderGuardian.class);
                linkedRiders.select(link.get("rider").get("id")).where(
                        cb.equal(link.get("tenantId"), tenantId), cb.equal(link.get("guardian").get("id"), subjectId),
                        cb.equal(link.get("status"), com.transportplatform.tms.features.rider.domain.RiderGuardianStatus.ACTIVE));
                association = cb.or(association, root.get("rider").get("id").in(linkedRiders));
            }
            return cb.and(cb.equal(root.get("tenantId"), tenantId), association);
        };
        return PageResponse.from(rideRepository.findAll(spec,
                PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)), Sort.by(Sort.Direction.DESC, "scheduledPickupAt", "id"))).map(rideMapper::toResponse));
    }

    @Transactional(readOnly = true)
    public RideResponse getCompanyRide(Long rideId) {
        return rideMapper.toResponse(rideAccessService.findRideForCompanyScope(rideId));
    }

    @Transactional
    public RideResponse createCompanyRide(RideUpsertRequest request) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        String tenantId = rideAccessService.requireCompanyTenantId();
        RideReferenceValidationService.ResolvedReferences references = rideReferenceValidationService.resolve(
                tenantId,
                request.riderId(),
                request.guardianId(),
                request.organizationId(),
                request.contractId(),
                request.serviceAreaId());
        Ride ride = new Ride();
        ride.setTenantId(tenantId);
        ride.setRideNumber(rideCodeGenerator.generate(tenantId));
        ride.setStatus(RideStatusWorkflow.resolveInitialStatus(request.status()));
        rideMapper.apply(ride, request, references);
        validateBusinessRules(ride);
        if(ride.getDriverId()!=null) dispatchValidation.requireAssignableDriver(ride.getTenantId(),ride,ride.getDriverId());
        if(ride.getVehicleId()!=null) dispatchValidation.requireAssignableVehicle(ride.getTenantId(),ride,ride.getVehicleId());
        Ride saved = rideRepository.save(ride);
        rideRepository.flush();
        if (saved.getTripType() == RideTripType.ROUND_TRIP) journeys.split(saved);
        rideEventService.recordRideCreated(saved, "Ride created.");
        recordAudit(saved, "CREATED", "Ride " + saved.getRideNumber() + " was created.", null, snapshot(saved));
        return rideMapper.toResponse(saved);
    }

    @Transactional
    public RideResponse updateCompanyRide(Long rideId, RideUpsertRequest request) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        return updateCompanyRide(rideId, request, null);
    }

    @Transactional
    public RideResponse updateCompanyRide(Long rideId, RideUpsertRequest request, Long expectedVersion) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND,HttpStatus.NOT_FOUND,"Company not found."));
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        if (expectedVersion != null && ride.getVersion() != expectedVersion) {
            throw new ApiException(ErrorCode.RESOURCE_CONFLICT, HttpStatus.CONFLICT,
                    "This ride changed since you opened it. Refresh and review the changes before saving.");
        }
        if (ride.getLinkedRideId() != null && request.tripType() != RideTripType.ONE_WAY) throw validationFailure("Edit each linked one-way journey separately.");
        if (ride.getLinkedRideId() != null) {
            if (!java.util.Objects.equals(request.riderId(), ride.getRider().getId())) throw validationFailure("Cancel and recreate both journey legs to change the passenger.");
            Ride paired = rideAccessService.findRideForCompanyScope(ride.getLinkedRideId());
            var outboundEnd = "OUTBOUND".equals(ride.getJourneyLeg()) ?
                    (request.scheduledDropoffAt() == null ? request.scheduledPickupAt() : request.scheduledDropoffAt()) :
                    (paired.getScheduledDropoffAt() == null ? paired.getScheduledPickupAt() : paired.getScheduledDropoffAt());
            var returnStart = "RETURN".equals(ride.getJourneyLeg()) ? request.scheduledPickupAt() : paired.getScheduledPickupAt();
            if (returnStart.isBefore(outboundEnd)) throw validationFailure("Return pickup cannot be before the outbound journey ends. Review both linked schedules.");
        }
        RideStatusWorkflow.ensureCanEdit(ride.getStatus());
        RideReferenceValidationService.ResolvedReferences references = rideReferenceValidationService.resolve(
                ride.getTenantId(),
                request.riderId(),
                request.guardianId(),
                request.organizationId(),
                request.contractId(),
                request.serviceAreaId());
        Object oldSnapshot = snapshot(ride);
        rideMapper.apply(ride, request, references);
        validateBusinessRules(ride);
        if(ride.getDriverId()!=null) dispatchValidation.requireAssignableDriver(ride.getTenantId(),ride,ride.getDriverId());
        if(ride.getVehicleId()!=null) dispatchValidation.requireAssignableVehicle(ride.getTenantId(),ride,ride.getVehicleId());
        Ride saved = rideRepository.save(ride);
        rideRepository.flush();
        if (saved.getTripType() == RideTripType.ROUND_TRIP) journeys.split(saved);
        recordAudit(saved, "UPDATED", "Ride " + saved.getRideNumber() + " was updated.", oldSnapshot,
                snapshot(saved));
        return rideMapper.toResponse(saved);
    }

    @Transactional
    public RideResponse splitCompanyRoundTrip(Long rideId) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        RideStatusWorkflow.ensureCanEdit(ride.getStatus());
        journeys.split(ride);
        return rideMapper.toResponse(ride);
    }

    @Transactional
    public RideResponse requestCompanyRide(Long rideId) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        RideStatusWorkflow.ensureCanRequest(ride.getStatus());
        return updateStatus(ride, RideStatus.REQUESTED, "REQUESTED",
                "Ride " + ride.getRideNumber() + " was submitted as requested.");
    }

    @Transactional
    public RideResponse reviewCompanyRide(Long rideId) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        RideStatusWorkflow.ensureCanReview(ride.getStatus());
        return updateStatus(ride, RideStatus.PENDING_REVIEW, "UNDER_REVIEW",
                "Ride " + ride.getRideNumber() + " was moved into review.");
    }

    @Transactional
    public RideResponse scheduleCompanyRide(Long rideId) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        if (serviceConfiguration.requiresTripApproval(ride.getTenantId())
                && ride.getStatus() != RideStatus.PENDING_REVIEW) {
            throw new ApiException(ErrorCode.INVALID_STATUS_TRANSITION, HttpStatus.BAD_REQUEST,
                    "This tenant requires a trip review before a ride can be scheduled.");
        }
        RideStatusWorkflow.ensureCanSchedule(ride.getStatus());
        return updateStatus(ride, RideStatus.SCHEDULED, "SCHEDULED",
                "Ride " + ride.getRideNumber() + " was scheduled.");
    }

    @Transactional
    public RideResponse markCompanyRideAssigned(Long rideId) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        RideStatusWorkflow.ensureCanMarkAssigned(ride.getStatus());
        if (ride.getDriverId() == null || ride.getVehicleId() == null) {
            throw validationFailure("Both driver and vehicle must be assigned before a ride can be marked assigned.");
        }
        return updateStatus(ride, RideStatus.ASSIGNED, "ASSIGNED",
                "Ride " + ride.getRideNumber() + " was marked assigned.");
    }

    @Transactional
    public RideResponse markCompanyRideDriverEnRoute(Long rideId) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        if (ride.getTripType() == com.transportplatform.tms.features.ride.domain.RideTripType.ROUND_TRIP) throw new ApiException(
                ErrorCode.RESOURCE_CONFLICT,HttpStatus.CONFLICT,"Dispatch must split this existing round trip into outbound and return journeys before departure.");
        RideStatusWorkflow.ensureCanMarkDriverEnRoute(ride.getStatus());
        evidence.requireDepartureReady(ride);
        if (ride.getDriverId() == null || ride.getVehicleId() == null) {
            throw validationFailure("Both driver and vehicle are required before departure.");
        }
        dispatchValidation.requireAssignableDriver(ride.getTenantId(), ride, ride.getDriverId());
        dispatchValidation.requireAssignableVehicle(ride.getTenantId(), ride, ride.getVehicleId());
        return updateStatus(ride, RideStatus.DRIVER_EN_ROUTE, "DRIVER_EN_ROUTE",
                "Driver is en route for ride " + ride.getRideNumber() + ".");
    }

    @Transactional
    public RideResponse markCompanyRideArrived(Long rideId) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        RideStatusWorkflow.ensureCanMarkArrived(ride.getStatus());
        evidence.requireMilestone(ride,"ARRIVED");
        return updateStatus(ride, RideStatus.ARRIVED, "ARRIVED",
                "Driver arrived for ride " + ride.getRideNumber() + ".");
    }

    @Transactional
    public RideResponse markCompanyRidePickedUp(Long rideId) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        RideStatusWorkflow.ensureCanMarkPickedUp(ride.getStatus());
        evidence.requireMilestone(ride,"PICKED_UP");
        return updateStatus(ride, RideStatus.PICKED_UP, "PICKED_UP",
                "Rider was picked up for ride " + ride.getRideNumber() + ".");
    }

    @Transactional
    public RideResponse markCompanyRideDroppedOff(Long rideId) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        RideStatusWorkflow.ensureCanMarkDroppedOff(ride.getStatus());
        evidence.requireMilestone(ride,"DROPPED_OFF");
        return updateStatus(ride, RideStatus.DROPPED_OFF, "DROPPED_OFF",
                "Rider was dropped off for ride " + ride.getRideNumber() + ".");
    }

    @Transactional
    public RideResponse completeCompanyRide(Long rideId) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        RideStatusWorkflow.ensureCanMarkCompleted(ride.getStatus());
        evidence.requireComplete(ride);
        RideResponse response = updateStatus(ride, RideStatus.COMPLETED, "COMPLETED",
                "Ride " + ride.getRideNumber() + " was completed.");
        driverEarningsService.createForCompletedRide(ride);
        return response;
    }

    @Transactional
    public RideResponse markCompanyRideNoShow(Long rideId) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        RideStatusWorkflow.ensureCanMarkNoShow(ride.getStatus());
        return updateStatus(ride, RideStatus.RIDER_NO_SHOW, "NO_SHOW",
                "Ride " + ride.getRideNumber() + " was marked as rider no show.");
    }

    @Transactional
    public RideResponse markCompanyRideMissed(Long rideId) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        RideStatusWorkflow.ensureCanMarkMissed(ride.getStatus());
        return updateStatus(ride, RideStatus.MISSED, "MISSED",
                "Ride " + ride.getRideNumber() + " was marked as missed.");
    }

    @Transactional
    public RideResponse markCompanyRideFailed(Long rideId) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        RideStatusWorkflow.ensureCanMarkFailed(ride.getStatus());
        return updateStatus(ride, RideStatus.FAILED, "FAILED",
                "Ride " + ride.getRideNumber() + " was marked as failed.");
    }

    @Transactional
    public RideResponse addCompanyRideNote(Long rideId, String note) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        String trimmedNote = trimToNull(note);
        if (trimmedNote == null) {
            throw validationFailure("Ride note cannot be blank.");
        }
        Object oldSnapshot = snapshot(ride);
        ride.setOperationalNotes(mergeNotes(ride.getOperationalNotes(), trimmedNote));
        Ride saved = rideRepository.save(ride);
        rideRepository.flush();
        rideEventService.recordNote(saved, trimmedNote);
        recordAudit(saved, "NOTE_ADDED", "Operational note added to ride " + saved.getRideNumber() + ".",
                oldSnapshot, snapshot(saved));
        return rideMapper.toResponse(saved);
    }

    @Transactional
    public RideResponse cancelCompanyRide(Long rideId, CancelRideRequest request) {
        dispatchTenants.lockForDispatch(rideAccessService.requireCompanyTenantId()).orElseThrow();
        Ride ride = rideAccessService.findRideForCompanyScope(rideId);
        RideStatusWorkflow.ensureCanCancel(ride.getStatus());
        Object oldSnapshot = snapshot(ride);
        RideStatus previousStatus = ride.getStatus();
        AuthenticatedUser currentUser = rideAccessService.requireCompanyUser();
        ride.setStatus(RideStatus.CANCELLED);
        ride.setCancellationReason(request.reason().trim());
        ride.setCancelledAt(Instant.now(clock));
        ride.setCancelledBy(currentUser.displayName());
        Ride saved = rideRepository.save(ride);
        rideRepository.flush();
        rideEventService.recordStatusChanged(saved, previousStatus, RideStatus.CANCELLED, request.reason().trim());
        recordAudit(saved, "CANCELLED", "Ride " + saved.getRideNumber() + " was cancelled.", oldSnapshot,
                snapshot(saved));
        notificationEventService.publishRideStatusChanged(saved, previousStatus, saved.getStatus());
        routeCompletion.afterTripChanged(saved);
        return rideMapper.toResponse(saved);
    }

    private RideResponse updateStatus(Ride ride, RideStatus targetStatus, String action, String summary) {
        Object oldSnapshot = snapshot(ride);
        RideStatus previousStatus = ride.getStatus();
        ride.setStatus(targetStatus);
        if (targetStatus != RideStatus.CANCELLED) {
            ride.setCancellationReason(null);
            ride.setCancelledAt(null);
            ride.setCancelledBy(null);
        }
        Ride saved = rideRepository.save(ride);
        rideRepository.flush();
        rideEventService.recordStatusChanged(saved, previousStatus, targetStatus, summary);
        recordAudit(saved, action, summary, oldSnapshot, snapshot(saved));
        notificationEventService.publishRideStatusChanged(saved, previousStatus, saved.getStatus());
        routeCompletion.afterTripChanged(saved);
        return rideMapper.toResponse(saved);
    }

    private void validateBusinessRules(Ride ride) {
        if (ride.getScheduledDropoffAt() != null
                && ride.getScheduledDropoffAt().isBefore(ride.getScheduledPickupAt())) {
            throw validationFailure("Scheduled dropoff time cannot be earlier than scheduled pickup time.");
        }
        if (ride.getTripType() == RideTripType.ONE_WAY) {
            if (ride.getReturnPickupAt() != null || ride.getReturnDropoffAt() != null) {
                throw validationFailure("Return trip times can only be provided for round-trip rides.");
            }
        } else {
            if (ride.getReturnPickupAt() == null || ride.getReturnDropoffAt() == null) {
                throw validationFailure("Return pickup and return dropoff times are required for round-trip rides.");
            }
            if (ride.getScheduledDropoffAt() != null
                    && ride.getReturnPickupAt().isBefore(ride.getScheduledDropoffAt())) {
                throw validationFailure("Return pickup time cannot be earlier than scheduled dropoff time.");
            }
            if (ride.getReturnDropoffAt().isBefore(ride.getReturnPickupAt())) {
                throw validationFailure("Return dropoff time cannot be earlier than return pickup time.");
            }
        }
        if (ride.getCompanionCount() < 0) {
            throw validationFailure("Companion count cannot be negative.");
        }
    }

    private ApiException validationFailure(String message) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, message);
    }

    private void recordAudit(Ride ride, String action, String summary, Object oldValue, Object newValue) {
        auditLogService.record(new AuditLogCommand(
                null,
                ride.getTenantId(),
                "RIDE",
                action,
                "RIDE",
                resolveEntityId(ride),
                summary,
                oldValue,
                newValue));
    }

    private String resolveEntityId(Ride ride) {
        if (ride.getId() != null) {
            return ride.getId().toString();
        }
        return ride.getRideNumber();
    }

    private Object snapshot(Ride ride) {
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("id", ride.getId());
        values.put("rideNumber", ride.getRideNumber());
        values.put("riderId", ride.getRider().getId());
        values.put("organizationId", ride.getOrganization() == null ? null : ride.getOrganization().getId());
        values.put("contractId", ride.getContract() == null ? null : ride.getContract().getId());
        values.put("serviceAreaId", ride.getServiceArea() == null ? null : ride.getServiceArea().getId());
        values.put("serviceType", ride.getServiceType() == null ? null : ride.getServiceType().name());
        values.put("tripType", ride.getTripType() == null ? null : ride.getTripType().name());
        values.put("tripPurpose", ride.getTripPurpose() == null ? null : ride.getTripPurpose().name());
        values.put("fundingSource", ride.getFundingSource() == null ? null : ride.getFundingSource().name());
        values.put("scheduledPickupAt", ride.getScheduledPickupAt());
        values.put("scheduledDropoffAt", ride.getScheduledDropoffAt());
        values.put("returnPickupAt", ride.getReturnPickupAt());
        values.put("returnDropoffAt", ride.getReturnDropoffAt());
        values.put("status", ride.getStatus() == null ? null : ride.getStatus().name());
        values.put("cancellationReason", ride.getCancellationReason());
        values.put("guardianId", ride.getGuardian() == null ? null : ride.getGuardian().getId());
        values.put("driverId", ride.getDriverId());
        values.put("vehicleId", ride.getVehicleId());
        values.put("quotedPrice", ride.getQuotedPrice());
        values.put("operationalNotes", ride.getOperationalNotes());
        values.put("internalNotes", ride.getInternalNotes());
        values.put("specialInstructions", ride.getSpecialInstructions());
        values.put("pickupAddressLine1", ride.getPickupAddressLine1());
        values.put("pickupAddressLine2", ride.getPickupAddressLine2());
        values.put("pickupCity", ride.getPickupCity());
        values.put("pickupState", ride.getPickupState());
        values.put("pickupZipCode", ride.getPickupZipCode());
        values.put("pickupCountry", ride.getPickupCountry());
        values.put("dropoffAddressLine1", ride.getDropoffAddressLine1());
        values.put("dropoffAddressLine2", ride.getDropoffAddressLine2());
        values.put("dropoffCity", ride.getDropoffCity());
        values.put("dropoffState", ride.getDropoffState());
        values.put("dropoffZipCode", ride.getDropoffZipCode());
        values.put("dropoffCountry", ride.getDropoffCountry());
        values.put("wheelchairRequired", ride.isWheelchairRequired());
        values.put("escortRequired", ride.isEscortRequired());
        values.put("companionCount", ride.getCompanionCount());
        values.put("billingType", ride.getBillingType());
        values.put("priorityLevel", ride.getPriorityLevel());
        values.put("cancelledAt", ride.getCancelledAt());
        values.put("cancelledBy", ride.getCancelledBy());
        values.put("linkedRideId", ride.getLinkedRideId());
        values.put("journeyLeg", ride.getJourneyLeg());
        values.put("routeId", ride.getRouteId());
        return values;
    }

    private String resolveSortField(String sortBy) {
        String resolved = sortBy == null ? "updatedAt" : sortBy;
        return switch (resolved) {
            case "createdAt", "updatedAt", "rideNumber", "scheduledPickupAt", "scheduledDropoffAt", "status" ->
                resolved;
            default -> "updatedAt";
        };
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private String mergeNotes(String existing, String note) {
        String trimmedExisting = trimToNull(existing);
        if (trimmedExisting == null) {
            return note;
        }
        return trimmedExisting + System.lineSeparator() + note;
    }
}