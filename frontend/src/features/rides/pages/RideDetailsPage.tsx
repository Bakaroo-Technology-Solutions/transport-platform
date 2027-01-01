import { useAuth } from "../../auth/context/AuthContext";
import { hasPermission as hasSessionPermission } from "../../auth/access";
import {TripEvidencePanel} from "./TripEvidencePanel";
import { driversApi } from "../../drivers/api/driversApi";
import { vehiclesApi } from "../../vehicles/api/vehiclesApi";
import { RecordHistoryPanel } from "../../../shared/components/RecordHistoryPanel";
import {
  Alert,
  Box,
  Button,
  Chip,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import AssignmentIndRoundedIcon from "@mui/icons-material/AssignmentIndRounded";
import AssignmentTurnedInRoundedIcon from "@mui/icons-material/AssignmentTurnedInRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import CancelRoundedIcon from "@mui/icons-material/CancelRounded";
import DirectionsCarFilledRoundedIcon from "@mui/icons-material/DirectionsCarFilledRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import NoteAddRoundedIcon from "@mui/icons-material/NoteAddRounded";
import RateReviewRoundedIcon from "@mui/icons-material/RateReviewRounded";
import { useEffect, useRef, useState } from "react";
import { Link as RouterLink, useNavigate, useParams } from "react-router-dom";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { LoadingState } from "../../../shared/components/LoadingState";
import { PageCard } from "../../../shared/components/PageCard";
import { SectionHeader } from "../../../shared/components/SectionHeader";
import { StatusChip } from "../../../shared/components/StatusChip";
import { useToast } from "../../../shared/providers/ToastProvider";
import { formatDateTime } from "../../../shared/utils/format";
import { dispatchApi, type LookupOption } from "../../dispatch/api/dispatchApi";
import {
  ridesApi,
  type RideEventRecord,
  type RideLocationSnapshotRecord,
  type RidePayload,
  type RideRecord,
} from "../api/ridesApi";
import { RideCancellationDialog } from "../components/RideCancellationDialog";
import { RideUpsertDialog } from "../components/RideUpsertDialog";
import { env } from "../../../shared/config/env";
import { getApiErrorMessage } from "../../../shared/api/client";

type RideAction = "request" | "review" | "schedule";
const ACTIVE_LOCATION_STATUSES = new Set([
  "ASSIGNED",
  "DRIVER_EN_ROUTE",
  "ARRIVED",
  "PICKED_UP",
  "DROPPED_OFF",
]);

function formatValue(value?: string | null) {
  return value?.trim() ? value : "-";
}

function formatCoordinate(value: number) {
  return value.toFixed(6);
}

function formatSpeed(speedMps: number | null) {
  if (speedMps == null) {
    return "-";
  }
  const speedKph = speedMps * 3.6;
  return `${speedKph.toFixed(1)} km/h`;
}

function buildSnapshotMapUrl(snapshot: RideLocationSnapshotRecord) {
  if (!env.googleMapsApiKey) {
    return null;
  }
  const params = new URLSearchParams({
    key: env.googleMapsApiKey,
    center: `${snapshot.latitude},${snapshot.longitude}`,
    zoom: "15",
    maptype: "roadmap",
  });
  return `https://www.google.com/maps/embed/v1/view?${params.toString()}`;
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <Stack spacing={0.5}>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body1">{value}</Typography>
    </Stack>
  );
}

export function RideDetailsPage() {
  const { session } = useAuth();
  const hasPermission = (permission: string) =>
    hasSessionPermission(session, permission);
  const canUpdateRide = hasPermission("RIDE_UPDATE");
  const canCancelRide = hasPermission("RIDE_CANCEL");
  const canCompleteRide = hasPermission("RIDE_COMPLETE");
  const canViewDispatch = hasPermission("DISPATCH_BOARD_VIEW");
  const navigate = useNavigate();
  const { rideId } = useParams();
  const resolvedRideId = Number(rideId);
  const { showError, showSuccess } = useToast();
  const [ride, setRide] = useState<RideRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionState, setActionState] = useState<RideAction | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [assignedDriverName, setAssignedDriverName] = useState<string | null>(
    null,
  );
  const [assignedVehicleName, setAssignedVehicleName] = useState<string | null>(
    null,
  );
  const [driverOptions, setDriverOptions] = useState<LookupOption[]>([]);
  const [vehicleOptions, setVehicleOptions] = useState<LookupOption[]>([]);
  const [selectedDriverId, setSelectedDriverId] = useState<number | "">("");
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | "">("");
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [supportingDataError, setSupportingDataError] = useState<string | null>(
    null,
  );
  const [events, setEvents] = useState<RideEventRecord[]>([]);
  const [locationSnapshot, setLocationSnapshot] =
    useState<RideLocationSnapshotRecord | null>(null);
  const loadRequestId = useRef(0);
  const [note, setNote] = useState("");
  const [noteLoading, setNoteLoading] = useState(false);
  const mapEmbedUrl = locationSnapshot
    ? buildSnapshotMapUrl(locationSnapshot)
    : null;

  async function loadRide() {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.allSettled([
        ridesApi.getById(resolvedRideId),
        ridesApi.getEvents(resolvedRideId),
        ridesApi.getLocationSnapshot(resolvedRideId),
        canViewDispatch ? dispatchApi.listDriverOptions() : Promise.resolve([]),
        canViewDispatch ? dispatchApi.listVehicleOptions() : Promise.resolve([]),
      ]);
      const [
        profile,
        eventResult,
        snapshotResult,
        driverResult,
        vehicleResult,
      ] = results;
      if (profile.status === "rejected") throw profile.reason;
      const response = profile.value;
      const [assignedDriver, assignedVehicle] = await Promise.allSettled([
        response.driverId && hasPermission("DRIVER_VIEW")
          ? driversApi.getById(response.driverId)
          : Promise.resolve(null),
        response.vehicleId && hasPermission("VEHICLE_VIEW")
          ? vehiclesApi.getById(response.vehicleId)
          : Promise.resolve(null),
      ]);
      if (requestId !== loadRequestId.current) return;
      setRide(response);
      setEvents(eventResult.status === "fulfilled" ? eventResult.value : []);
      setLocationSnapshot(
        snapshotResult.status === "fulfilled" ? snapshotResult.value : null,
      );
      setDriverOptions(driverResult.status === "fulfilled" ? driverResult.value : []);
      setVehicleOptions(vehicleResult.status === "fulfilled" ? vehicleResult.value : []);
      const labels = ["trip details", "ride events", "location", "driver options", "vehicle options"];
      const failed = results.flatMap((result, index) => result.status === "rejected" ? [labels[index]] : []);
      setSupportingDataError(
        failed.length ? `Some supporting information could not be loaded: ${failed.join(", ")}.` : null,
      );
      setSelectedDriverId(response.driverId ?? "");
      setSelectedVehicleId(response.vehicleId ?? "");
      setAssignedDriverName(
        assignedDriver.status === "fulfilled" && assignedDriver.value
          ? `${[assignedDriver.value.firstName, assignedDriver.value.middleName, assignedDriver.value.lastName].filter(Boolean).join(" ")} (${assignedDriver.value.driverCode})`
          : response.driverId
            ? `Driver #${response.driverId} (details unavailable)`
            : null,
      );
      setAssignedVehicleName(
        assignedVehicle.status === "fulfilled" && assignedVehicle.value
          ? `${assignedVehicle.value.vehicleCode} · ${assignedVehicle.value.make} ${assignedVehicle.value.model} · ${assignedVehicle.value.plateNumber}`
          : response.vehicleId
            ? `Vehicle #${response.vehicleId} (details unavailable)`
            : null,
      );
    } catch (_caughtError) {
      if (requestId === loadRequestId.current) {
        setError(getApiErrorMessage(_caughtError, "Ride details could not be loaded."));
        setRide(null);
        setLocationSnapshot(null);
      }
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (!Number.isSafeInteger(resolvedRideId) || resolvedRideId <= 0) {
      setRide(null);
      setLocationSnapshot(null);
      setError("Ride was not found.");
      setLoading(false);
      return;
    }
    void loadRide();
    return () => { loadRequestId.current += 1; };
  }, [resolvedRideId, session?.identity.effectivePermissions]);

  useEffect(() => {
    if (!ride || ride.id !== resolvedRideId || !ACTIVE_LOCATION_STATUSES.has(ride.status)) {
      return;
    }
    let active = true;
    const timer = window.setInterval(() => {
      void ridesApi
        .getLocationSnapshot(resolvedRideId)
        .then((snapshot) => { if (active) setLocationSnapshot(snapshot); })
        .catch(() => undefined);
    }, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [ride?.status, resolvedRideId]);

  async function handleSubmit(payload: RidePayload) {
    if (!ride || !canUpdateRide) {
      return;
    }
    setSaving(true);
    try {
      await ridesApi.update(ride.id, payload);
      showSuccess("Ride updated successfully.");
      setDialogOpen(false);
      await loadRide();
    } catch (_caughtError) {
      showError(_caughtError, "Ride changes could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAction() {
    if (!ride || !actionState || !canUpdateRide) {
      return;
    }
    setActionLoading(true);
    try {
      switch (actionState) {
        case "request":
          await ridesApi.request(ride.id);
          break;
        case "review":
          await ridesApi.review(ride.id);
          break;
        case "schedule":
          await ridesApi.schedule(ride.id);
          break;
      }
      showSuccess("Ride status updated successfully.");
      setActionState(null);
      await loadRide();
    } catch (_caughtError) {
      showError(_caughtError, "The ride action could not be completed.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCancel(reason: string) {
    if (!ride || !canCancelRide) {
      return;
    }
    setCancelLoading(true);
    try {
      await ridesApi.cancel(ride.id, reason);
      showSuccess("Ride cancelled successfully.");
      setCancelOpen(false);
      await loadRide();
    } catch (_caughtError) {
      showError(_caughtError, "The ride could not be cancelled.");
    } finally {
      setCancelLoading(false);
    }
  }

  async function handleAssignmentSave() {
    if (!ride) return;
    const hasExistingResources = Boolean(ride.driverId || ride.vehicleId);
    if (
      hasExistingResources
        ? !hasPermission("DISPATCH_REASSIGN")
        : !hasPermission("DISPATCH_ASSIGN")
    ) return;
    setAssignmentLoading(true);
    try {
      const driverId = selectedDriverId === "" ? null : selectedDriverId;
      const vehicleId = selectedVehicleId === "" ? null : selectedVehicleId;
      if (hasExistingResources) {
        await dispatchApi.replaceResources(ride.id, {
          driverId,
          vehicleId,
          expectedVersion: ride.version,
        });
      } else {
        await dispatchApi.assignResources(ride.id, { driverId, vehicleId });
      }
      showSuccess("Ride resources updated successfully.");
      await loadRide();
    } catch (_caughtError) {
      showError(_caughtError, "Ride resources could not be updated.");
    } finally {
      setAssignmentLoading(false);
    }
  }

  async function handleOperationalAction(
    action:
      | "markAssigned"
      | "driverEnRoute"
      | "arrived"
      | "pickedUp"
      | "droppedOff"
      | "complete"
      | "noShow"
      | "missed"
      | "failed",
  ) {
    if (!ride ||
      (action === "markAssigned"
        ? !hasPermission("RIDE_ASSIGN")
        : action === "complete"
          ? !canCompleteRide
          : !canUpdateRide)) {
      return;
    }
    try {
      switch (action) {
        case "markAssigned":
          await ridesApi.markAssigned(ride.id);
          break;
        case "driverEnRoute":
          await ridesApi.markDriverEnRoute(ride.id);
          break;
        case "arrived":
          await ridesApi.markArrived(ride.id);
          break;
        case "pickedUp":
          await ridesApi.markPickedUp(ride.id);
          break;
        case "droppedOff":
          await ridesApi.markDroppedOff(ride.id);
          break;
        case "complete":
          await ridesApi.complete(ride.id);
          break;
        case "noShow":
          await ridesApi.markNoShow(ride.id);
          break;
        case "missed":
          await ridesApi.markMissed(ride.id);
          break;
        case "failed":
          await ridesApi.markFailed(ride.id);
          break;
      }
      showSuccess("Ride status updated successfully.");
      await loadRide();
    } catch (_caughtError) {
      showError(_caughtError, "The ride status could not be updated.");
    }
  }

  async function handleAddNote() {
    if (!ride || !note.trim() || !canUpdateRide) {
      return;
    }
    setNoteLoading(true);
    try {
      await ridesApi.addEventNote(ride.id, note.trim());
      showSuccess("Ride note added successfully.");
      setNote("");
      await loadRide();
    } catch (_caughtError) {
      showError(_caughtError, "Ride note could not be added.");
    } finally {
      setNoteLoading(false);
    }
  }

  if (loading) {
    return <LoadingState />;
  }

  if (error || !ride) {
    return (
      <Stack spacing={3}>
        <Button
          component={RouterLink}
          to="/company/rides"
          startIcon={<ArrowBackRoundedIcon />}
          sx={{ alignSelf: "flex-start" }}
        >
          Back to Ride Management
        </Button>
        <Alert severity="error">{error ?? "Ride was not found."}</Alert>
      </Stack>
    );
  }

  const actionCopy: Record<
    RideAction,
    { title: string; description: string; label: string }
  > = {
    request: {
      title: "Submit Ride Request",
      description:
        "Move this ride into the request queue so it can continue through review and scheduling.",
      label: "Submit Request",
    },
    review: {
      title: "Move Ride to Review",
      description:
        "Flag this ride for review so operations can verify the trip details and references.",
      label: "Move to Review",
    },
    schedule: {
      title: "Schedule Ride",
      description:
        "Mark this ride as scheduled to preserve a clean lifecycle signal for downstream operational workflows.",
      label: "Schedule Ride",
    },
  };

  return (
    <Stack spacing={3}>
      <Button
        component={RouterLink}
        to="/company/rides"
        startIcon={<ArrowBackRoundedIcon />}
        sx={{ alignSelf: "flex-start" }}
      >
        Back to Ride Management
      </Button>

      <SectionHeader
        eyebrow="Company Operations"
        title="Ride Details"
        description="Review lifecycle state, rider context, trip timing, and operational notes for this ride record."
      >
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
          {canUpdateRide ? <Button
            variant="outlined"
            startIcon={<EditRoundedIcon />}
            onClick={() => setDialogOpen(true)}
            disabled={
              ![
                "DRAFT",
                "REQUESTED",
                "PENDING_REVIEW",
                "SCHEDULED",
                "ASSIGNED",
              ].includes(ride.status)
            }
          >
            Update Ride
          </Button> : null}
          {ride.recurrenceScheduleId && hasPermission("RECURRING_RIDE_VIEW") ? (
            <Button
              variant="outlined"
              startIcon={<LinkRoundedIcon />}
              onClick={() =>
                navigate(
                  `/company/recurring-rides/${ride.recurrenceScheduleId}`,
                )
              }
            >
              View Recurring Schedule
            </Button>
          ) : null}
        </Stack>
      </SectionHeader>

      {supportingDataError ? (
        <Alert
          severity="warning"
          action={<Button onClick={() => void loadRide()}>Retry</Button>}
        >
          {supportingDataError}
        </Alert>
      ) : null}
      <PageCard>
        <Stack spacing={2}>
          <Typography variant="overline" color="secondary.main">
            Ride Summary
          </Typography>
          <Typography variant="h3">{ride.rideNumber}</Typography>
          {ride.linkedRideId ? (
            <Alert severity="info">
              {ride.journeyLeg === "RETURN" ? "Return" : "Outbound"} journey.
              Each leg is assigned, billed, cancelled, and completed separately.{" "}
              <Button
                component={RouterLink}
                to={`/company/rides/${ride.linkedRideId}`}
              >
                View paired journey
              </Button>
            </Alert>
          ) : null}
          {ride.tripType === "ROUND_TRIP" && !ride.linkedRideId &&
          hasPermission("RIDE_CREATE") ? (
            <Button
              onClick={() => {
                void ridesApi
                  .splitRoundTrip(ride.id)
                  .then(() => window.location.reload())
                  .catch((error) =>
                    showError(error, "The round trip could not be split."),
                  );
              }}
            >
              Split into outbound and return journeys
            </Button>
          ) : null}
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={1.5}
            useFlexGap
            flexWrap="wrap"
          >
            <StatusChip value={ride.status} />
            <StatusChip value={ride.serviceType} />
            <StatusChip value={ride.tripType} />
            {ride.priorityLevel ? (
              <StatusChip value={ride.priorityLevel} />
            ) : null}
            {ride.billingType ? <StatusChip value={ride.billingType} /> : null}
            {ride.recurrenceCode ? (
              <Chip
                label={ride.recurrenceCode}
                color="secondary"
                variant="outlined"
              />
            ) : null}
          </Stack>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={1.5}
            useFlexGap
            flexWrap="wrap"
          >
            {canUpdateRide && ride.status === "DRAFT" ? (
              <Button
                startIcon={<AssignmentTurnedInRoundedIcon />}
                onClick={() => setActionState("request")}
              >
                Submit Request
              </Button>
            ) : null}
            {canUpdateRide && (ride.status === "DRAFT" || ride.status === "REQUESTED") ? (
              <Button
                startIcon={<RateReviewRoundedIcon />}
                onClick={() => setActionState("review")}
              >
                Move to Review
              </Button>
            ) : null}
            {canUpdateRide && (ride.status === "DRAFT" || ride.status === "PENDING_REVIEW") ? (
              <Button
                startIcon={<CalendarMonthRoundedIcon />}
                onClick={() => setActionState("schedule")}
              >
                Schedule Ride
              </Button>
            ) : null}
            {[
              "DRAFT",
              "REQUESTED",
              "PENDING_REVIEW",
              "SCHEDULED",
              "ASSIGNED",
            ].includes(ride.status) && canCancelRide ? (
              <Button
                startIcon={<CancelRoundedIcon />}
                color="error"
                onClick={() => setCancelOpen(true)}
              >
                Cancel Ride
              </Button>
            ) : null}
            {canViewDispatch ? <Button
              component={RouterLink}
              to="/company/dispatch"
              variant="outlined"
            >
              Open Dispatch Board
            </Button> : null}
          </Stack>
        </Stack>
      </PageCard>

      <Box
        sx={{
          display: "grid",
          gap: 3,
          gridTemplateColumns: { xs: "1fr", lg: "repeat(2, minmax(0, 1fr))" },
        }}
      >
        <PageCard>
          <Stack spacing={2}>
            <Typography variant="h5">Rider and Service Context</Typography>
            <Stack direction="row" gap={1} flexWrap="wrap">
              {hasPermission("RIDER_VIEW") ? <Button
                component={RouterLink}
                to={`/company/riders/${ride.riderId}`}
              >
                View rider
              </Button> : null}
              {ride.guardianId && hasPermission("GUARDIAN_VIEW") ? (
                <Button
                  component={RouterLink}
                  to={`/company/guardians/${ride.guardianId}`}
                >
                  View guardian
                </Button>
              ) : null}
            </Stack>
            <DetailField
              label="Quoted Price"
              value={
                ride.quotedPrice == null
                  ? "Not quoted"
                  : new Intl.NumberFormat("en-US", {
                      maximumFractionDigits: 2,
                      minimumFractionDigits: 2,
                    }).format(ride.quotedPrice)
              }
            />
            <DetailField
              label="Rider"
              value={`${ride.riderName} (${ride.riderCode})`}
            />
            <DetailField
              label="Guardian"
              value={formatValue(ride.guardianName)}
            />
            <DetailField
              label="Organization"
              value={formatValue(ride.organizationName)}
            />
            <DetailField
              label="Contract"
              value={formatValue(
                [ride.contractCode, ride.contractName]
                  .filter(Boolean)
                  .join(" · "),
              )}
            />
            <DetailField
              label="Service Area"
              value={formatValue(ride.serviceAreaName)}
            />
            <DetailField
              label="Trip Purpose"
              value={ride.tripPurpose?.replace(/_/g, " ") ?? "-"}
            />
            <DetailField
              label="Funding Source"
              value={ride.fundingSource?.replace(/_/g, " ") ?? "-"}
            />
          </Stack>
        </PageCard>

        <PageCard>
          <Stack spacing={2}>
            <Typography variant="h5">Schedule and Routing</Typography>
            <DetailField
              label="Scheduled Pickup"
              value={formatDateTime(ride.scheduledPickupAt)}
            />
            <DetailField
              label="Scheduled Dropoff"
              value={formatValue(
                ride.scheduledDropoffAt
                  ? formatDateTime(ride.scheduledDropoffAt)
                  : "-",
              )}
            />
            <DetailField
              label="Return Pickup"
              value={formatValue(
                ride.returnPickupAt ? formatDateTime(ride.returnPickupAt) : "-",
              )}
            />
            <DetailField
              label="Return Dropoff"
              value={formatValue(
                ride.returnDropoffAt
                  ? formatDateTime(ride.returnDropoffAt)
                  : "-",
              )}
            />
          </Stack>
        </PageCard>

        <PageCard>
          <Stack spacing={2}>
            <Typography variant="h5">Pickup Location</Typography>
            <Typography color="text.secondary">
              {[
                ride.pickupAddressLine1,
                ride.pickupAddressLine2,
                `${ride.pickupCity}, ${ride.pickupState} ${ride.pickupZipCode}`,
                ride.pickupCountry,
              ]
                .filter(Boolean)
                .join("\n")}
            </Typography>
          </Stack>
        </PageCard>

        <PageCard>
          <Stack spacing={2}>
            <Typography variant="h5">Dropoff Location</Typography>
            <Typography color="text.secondary">
              {[
                ride.dropoffAddressLine1,
                ride.dropoffAddressLine2,
                `${ride.dropoffCity}, ${ride.dropoffState} ${ride.dropoffZipCode}`,
                ride.dropoffCountry,
              ]
                .filter(Boolean)
                .join("\n")}
            </Typography>
          </Stack>
        </PageCard>

        <PageCard>
          <Stack spacing={2}>
            <Typography variant="h5">Dispatch Assignment</Typography>
            <DetailField
              label="Assigned Driver"
              value={formatValue(
                assignedDriverName ??
                  driverOptions.find((item) => item.id === ride.driverId)
                    ?.label ??
                  null,
              )}
            />
            <DetailField
              label="Assigned Vehicle"
              value={formatValue(
                assignedVehicleName ??
                  vehicleOptions.find((item) => item.id === ride.vehicleId)
                    ?.label ??
                  null,
              )}
            />
            <Stack direction="row" gap={1} flexWrap="wrap">
              {ride.driverId && hasPermission("DRIVER_VIEW") ? (
                <Button
                  component={RouterLink}
                  to={`/company/drivers/${ride.driverId}`}
                >
                  View assigned driver
                </Button>
              ) : null}
              {ride.vehicleId && hasPermission("VEHICLE_VIEW") ? (
                <Button
                  component={RouterLink}
                  to={`/company/vehicles/${ride.vehicleId}`}
                >
                  View assigned vehicle
                </Button>
              ) : null}
              {ride.routeId && hasPermission("ROUTE_VIEW") ? (
                <Button
                  component={RouterLink}
                  to={`/company/routes/${ride.routeId}`}
                >
                  View route
                </Button>
              ) : null}
            </Stack>
            <DetailField
              label="Route Link"
              value={
                ride.routeId ? `Route ${ride.routeId}` : "Not assigned to route"
              }
            />
            {canViewDispatch &&
            (ride.driverId || ride.vehicleId
              ? hasPermission("DISPATCH_REASSIGN")
              : hasPermission("DISPATCH_ASSIGN")) ? <>
            <TextField
              select
              label="Driver"
              value={selectedDriverId}
              onChange={(event) =>
                setSelectedDriverId(
                  event.target.value === "" ? "" : Number(event.target.value),
                )
              }
            >
              <MenuItem value="">No change</MenuItem>
              {ride.driverId &&
              !driverOptions.some((item) => item.id === ride.driverId) ? (
                <MenuItem value={ride.driverId} disabled>
                  {assignedDriverName || `Driver #${ride.driverId}`} (current
                  assignment)
                </MenuItem>
              ) : null}
              {driverOptions.map((option) => (
                <MenuItem key={option.id} value={option.id}>
                  {option.label}
                  {option.code ? ` (${option.code})` : ""}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Vehicle"
              value={selectedVehicleId}
              onChange={(event) =>
                setSelectedVehicleId(
                  event.target.value === "" ? "" : Number(event.target.value),
                )
              }
            >
              <MenuItem value="">No change</MenuItem>
              {ride.vehicleId &&
              !vehicleOptions.some((item) => item.id === ride.vehicleId) ? (
                <MenuItem value={ride.vehicleId} disabled>
                  {assignedVehicleName || `Vehicle #${ride.vehicleId}`} (current
                  assignment)
                </MenuItem>
              ) : null}
              {vehicleOptions.map((option) => (
                <MenuItem key={option.id} value={option.id}>
                  {option.label}
                  {option.code ? ` (${option.code})` : ""}
                </MenuItem>
              ))}
            </TextField>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
              <Button
                startIcon={<AssignmentIndRoundedIcon />}
                variant="contained"
                onClick={() => void handleAssignmentSave()}
                disabled={assignmentLoading}
              >
                Save Assignment
              </Button>
              {ride.driverId && hasPermission("DISPATCH_REASSIGN") ? (
                <Button
                  onClick={() =>
                    void dispatchApi
                      .unassignDriver(ride.id)
                      .then(loadRide)
                      .catch((_caughtError) =>
                        showError(
                          _caughtError,
                          "Driver assignment could not be removed.",
                        ),
                      )
                  }
                >
                  Remove Driver
                </Button>
              ) : null}
              {ride.vehicleId && hasPermission("DISPATCH_REASSIGN") ? (
                <Button
                  startIcon={<DirectionsCarFilledRoundedIcon />}
                  onClick={() =>
                    void dispatchApi
                      .unassignVehicle(ride.id)
                      .then(loadRide)
                      .catch((_caughtError) =>
                        showError(
                          _caughtError,
                          "Vehicle assignment could not be removed.",
                        ),
                      )
                  }
                >
                  Remove Vehicle
                </Button>
              ) : null}
            </Stack>
            </> : null}
          </Stack>
        </PageCard>

        <PageCard>
          <Stack spacing={2}>
            <Typography variant="h5">Driver Location Snapshot</Typography>
            {locationSnapshot ? (
              <>
                <DetailField
                  label="Captured"
                  value={formatDateTime(locationSnapshot.capturedAt)}
                />
                <DetailField
                  label="Latitude"
                  value={formatCoordinate(locationSnapshot.latitude)}
                />
                <DetailField
                  label="Longitude"
                  value={formatCoordinate(locationSnapshot.longitude)}
                />
                <DetailField
                  label="Accuracy"
                  value={
                    locationSnapshot.accuracyMeters != null
                      ? `${locationSnapshot.accuracyMeters.toFixed(1)} m`
                      : "-"
                  }
                />
                <DetailField
                  label="Speed"
                  value={formatSpeed(locationSnapshot.speedMps)}
                />
                <DetailField
                  label="Heading"
                  value={
                    locationSnapshot.headingDegrees != null
                      ? `${locationSnapshot.headingDegrees.toFixed(0)}°`
                      : "-"
                  }
                />
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                  <Button
                    variant="outlined"
                    component="a"
                    href={`https://maps.google.com/?q=${locationSnapshot.latitude},${locationSnapshot.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open in Maps
                  </Button>
                  <Button
                    variant="text"
                    onClick={() =>
                      void ridesApi
                        .getLocationSnapshot(ride.id)
                        .then(setLocationSnapshot)
                        .catch((_caughtError) =>
                          showError(
                            _caughtError,
                            "Driver location snapshot could not be refreshed.",
                          ),
                        )
                    }
                  >
                    Refresh Snapshot
                  </Button>
                </Stack>
                {mapEmbedUrl ? (
                  <Box
                    component="iframe"
                    title="Driver location map"
                    src={mapEmbedUrl}
                    sx={{
                      border: 0,
                      width: "100%",
                      minHeight: 320,
                      borderRadius: 3,
                      overflow: "hidden",
                    }}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                ) : (
                  <Alert severity="info">
                    Google Maps API key is not configured. Set
                    VITE_GOOGLE_MAPS_API_KEY to render the embedded map.
                  </Alert>
                )}
              </>
            ) : (
              <Alert severity="info">
                No driver location snapshot has been captured for this ride yet.
              </Alert>
            )}
          </Stack>
        </PageCard>

        <PageCard>
          <Stack spacing={2}>
            <Typography variant="h5">Accessibility and Notes</Typography>
            <DetailField
              label="Wheelchair Required"
              value={ride.wheelchairRequired ? "Yes" : "No"}
            />
            <DetailField
              label="Escort Required"
              value={ride.escortRequired ? "Yes" : "No"}
            />
            <DetailField
              label="Companion Count"
              value={String(ride.companionCount)}
            />
            <DetailField
              label="Special Instructions"
              value={formatValue(ride.specialInstructions)}
            />
            <DetailField
              label="Internal Notes"
              value={formatValue(ride.internalNotes)}
            />
            <DetailField
              label="Operational Notes"
              value={formatValue(ride.operationalNotes)}
            />
          </Stack>
        </PageCard>

        <PageCard>
          <Stack spacing={2}>
            <Typography variant="h5">Operational Actions</Typography>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1.5}
              useFlexGap
              flexWrap="wrap"
            >
              {hasPermission("RIDE_ASSIGN") && ride.status === "SCHEDULED" &&
              ride.driverId &&
              ride.vehicleId ? (
                <Button
                  onClick={() => void handleOperationalAction("markAssigned")}
                >
                  Mark Assigned
                </Button>
              ) : null}
              {canUpdateRide && ride.status === "ASSIGNED" ? (
                <Button
                  onClick={() => void handleOperationalAction("driverEnRoute")}
                >
                  Driver En Route
                </Button>
              ) : null}
              {canUpdateRide && ride.status === "DRIVER_EN_ROUTE" ? (
                <Button onClick={() => void handleOperationalAction("arrived")}>
                  Arrived
                </Button>
              ) : null}
              {canUpdateRide && ride.status === "ARRIVED" ? (
                <Button
                  onClick={() => void handleOperationalAction("pickedUp")}
                >
                  Picked Up
                </Button>
              ) : null}
              {canUpdateRide && ride.status === "PICKED_UP" ? (
                <Button
                  onClick={() => void handleOperationalAction("droppedOff")}
                >
                  Dropped Off
                </Button>
              ) : null}
              {canCompleteRide && ride.status === "DROPPED_OFF" ? (
                <Button
                  onClick={() => void handleOperationalAction("complete")}
                >
                  Complete
                </Button>
              ) : null}
              {canUpdateRide && ride.status === "ARRIVED" ? (
                <Button
                  color="warning"
                  onClick={() => void handleOperationalAction("noShow")}
                >
                  No Show
                </Button>
              ) : null}
              {canUpdateRide && (ride.status === "SCHEDULED" || ride.status === "ASSIGNED") ? (
                <Button
                  color="warning"
                  onClick={() => void handleOperationalAction("missed")}
                >
                  Missed
                </Button>
              ) : null}
              {[
                "ASSIGNED",
                "DRIVER_EN_ROUTE",
                "ARRIVED",
                "PICKED_UP",
                "DROPPED_OFF",
              ].includes(ride.status) && canUpdateRide ? (
                <Button
                  color="error"
                  onClick={() => void handleOperationalAction("failed")}
                >
                  Failed
                </Button>
              ) : null}
            </Stack>
          </Stack>
        </PageCard>

        <PageCard>
          <Stack spacing={2}>
            <Typography variant="h5">Audit and Lifecycle</Typography>
            <DetailField
              label="Created By"
              value={`${ride.createdBy} · ${formatDateTime(ride.createdAt)}`}
            />
            <DetailField
              label="Updated By"
              value={`${ride.updatedBy} · ${formatDateTime(ride.updatedAt)}`}
            />
            <DetailField
              label="Cancelled By"
              value={formatValue(ride.cancelledBy)}
            />
            <DetailField
              label="Cancelled At"
              value={formatValue(
                ride.cancelledAt ? formatDateTime(ride.cancelledAt) : "-",
              )}
            />
            <DetailField
              label="Cancellation Reason"
              value={formatValue(ride.cancellationReason)}
            />
          </Stack>
        </PageCard>
      </Box>

      <PageCard>
        <Stack spacing={2}>
          <Typography variant="h5">Ride Event Timeline</Typography>
          {canUpdateRide ? <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
            <TextField
              label="Add operational note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              multiline
              minRows={2}
              fullWidth
            />
            <Button
              startIcon={<NoteAddRoundedIcon />}
              variant="contained"
              onClick={() => void handleAddNote()}
              disabled={noteLoading || !note.trim()}
            >
              Add Note
            </Button>
          </Stack> : null}
          <Stack spacing={1.5}>
            {events.length === 0 ? (
              <Typography color="text.secondary">
                No ride events recorded yet.
              </Typography>
            ) : (
              events.map((event) => (
                <Paper
                  key={event.id}
                  elevation={0}
                  sx={{
                    p: 2,
                    border: "1px solid",
                    borderColor: "divider",
                  }}
                >
                  <Stack spacing={0.75}>
                    <Stack
                      direction={{ xs: "column", sm: "row" }}
                      justifyContent="space-between"
                      spacing={1}
                    >
                      <Typography fontWeight={700}>
                        {event.eventType.replaceAll("_", " ")}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {formatDateTime(event.createdAt)}
                      </Typography>
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      {event.actorName ?? event.actorEmail ?? "System"}
                    </Typography>
                    {event.previousStatus || event.newStatus ? (
                      <Typography variant="caption" color="text.secondary">
                        {event.previousStatus ?? "-"} to{" "}
                        {event.newStatus ?? "-"}
                      </Typography>
                    ) : null}
                    {event.notes ? (
                      <Typography variant="body2">{event.notes}</Typography>
                    ) : null}
                  </Stack>
                </Paper>
              ))
            )}
          </Stack>
        </Stack>
      </PageCard>

      <TripEvidencePanel
        rideId={ride.id}
        status={ride.status}
        canEditStops={canUpdateRide}
        canApproveException={canCompleteRide}
      />
      <RecordHistoryPanel
        entityType="RIDE"
        entityId={ride.id}
        updatedAt={JSON.stringify([ride.updatedAt, events])}
      />

      <RideUpsertDialog
        open={dialogOpen}
        ride={ride}
        loading={saving}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleSubmit}
      />

      <RideCancellationDialog
        open={cancelOpen}
        loading={cancelLoading}
        rideLabel={
          ride.linkedRideId
            ? `${ride.rideNumber} (this leg only; the paired journey is separate)`
            : ride.rideNumber
        }
        onClose={() => setCancelOpen(false)}
        onSubmit={handleCancel}
      />

      <ConfirmDialog
        open={Boolean(actionState)}
        title={actionState ? actionCopy[actionState].title : "Ride Action"}
        description={actionState ? actionCopy[actionState].description : ""}
        confirmLabel={actionState ? actionCopy[actionState].label : "Confirm"}
        loading={actionLoading}
        onCancel={() => setActionState(null)}
        onConfirm={() => void handleAction()}
      />
    </Stack>
  );
}
