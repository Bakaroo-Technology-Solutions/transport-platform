import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { driverPortalApi } from '@api/driverPortalApi';
import { getSessionValue, setSessionValue, deleteSessionValue } from '@auth/sessionStorage';
import { SESSION_KEY } from '@api/client';
import type { AuthSession } from '@auth/types';
import { hasPermission, isValidAuthSession, mobileRoleGroup } from '@auth/access';
import { isTrackableTrip } from '@utils/tripPresentation';

import { locationAge, validCoordinates, LOCATION_STALE_MS } from '@utils/locationQuality';
import { logClientEvent } from '@utils/clientTelemetry';

const TASK = 'active-trip-location';
const KEY = 'active-trip-tracking';
interface ActiveTrip { rideId: number; tenantId: string; userId: number }
export const useTrackingState = create<{ rideId: number | null; lastSyncedAt: string | null; message: string; active: boolean }>(() => ({
  rideId: null, lastSyncedAt: null, message: 'Tracking is off', active: false,
}));
let trackingGeneration = 0;
let sharingSuspended = false;
let foregroundBusy = false;
let lastUploadedTimestamp = 0;
let uploadTransition: Promise<void> = Promise.resolve();
const GPS_TIMEOUT_MS = 20_000;
async function currentPosition() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('GPS timeout')), GPS_TIMEOUT_MS); }),
    ]);
  } finally { if (timer) clearTimeout(timer); }
}
let nativeTransition: Promise<void> = Promise.resolve();
const sameTrip = (a: ActiveTrip | null, b: ActiveTrip) => a?.rideId === b.rideId && a.tenantId === b.tenantId && a.userId === b.userId;
function nativeUpdate(operation: () => Promise<void>) {
  const pending = nativeTransition.then(operation, operation);
  nativeTransition = pending.catch(() => undefined);
  return pending;
}
async function storedTrip(): Promise<ActiveTrip | null> {
  try {
    const raw = await getSessionValue(KEY);
    const trip = raw ? JSON.parse(raw) as ActiveTrip : null;
    return trip && Number.isSafeInteger(trip.rideId) && trip.rideId > 0 && Number.isSafeInteger(trip.userId) && trip.tenantId ? trip : null;
  } catch { return null; }
}
async function sessionMatches(trip: ActiveTrip) {
  try {
    const raw = await getSessionValue(SESSION_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!isValidAuthSession(parsed)) return false;
    const session: AuthSession = parsed;
    return mobileRoleGroup(session) === '(driver)' && hasPermission(session, 'DRIVER_PORTAL_RIDE_STATUS_UPDATE')
      && session.identity.id === trip.userId && session.identity.tenantId === trip.tenantId;
  } catch { return false; }
}
async function owner(): Promise<ActiveTrip | null> {
  const trip = await storedTrip();
  return trip && await sessionMatches(trip) ? trip : null;
}
function send(location: Location.LocationObject, trip: ActiveTrip, epoch: number) {
  const pending = uploadTransition.then(() => upload(location, trip, epoch));
  uploadTransition = pending.catch(() => undefined);
  return pending;
}
async function upload(location: Location.LocationObject, trip: ActiveTrip, epoch: number) {
  if (sharingSuspended || epoch !== trackingGeneration || !sameTrip(await owner(), trip) || epoch !== trackingGeneration) return;
  const age = locationAge(location?.timestamp);
  if (!location?.coords || !validCoordinates(location.coords.latitude, location.coords.longitude)
    || age == null || age >= LOCATION_STALE_MS) {
    useTrackingState.setState({ message: 'Waiting for a fresh GPS location. Check location services.' });
    return;
  }
  if (location.timestamp <= lastUploadedTimestamp) return;
  await driverPortalApi.captureRideLocationSnapshot(trip.rideId, {
    latitude: location.coords.latitude, longitude: location.coords.longitude,
    accuracyMeters: Number.isFinite(location.coords.accuracy) && location.coords.accuracy! >= 0 ? location.coords.accuracy : null, speedMps: Number.isFinite(location.coords.speed) && location.coords.speed! >= 0 ? location.coords.speed : null,
    headingDegrees: Number.isFinite(location.coords.heading) && location.coords.heading! >= 0 && location.coords.heading! <= 360 ? location.coords.heading : null, capturedAt: new Date(location.timestamp).toISOString(),
  });
  if (epoch === trackingGeneration) lastUploadedTimestamp = location.timestamp;
  if (epoch === trackingGeneration) useTrackingState.setState({ rideId: trip.rideId, active: true, message: useTrackingState.getState().message === 'Tracking is off' ? 'Active trip location sharing' : useTrackingState.getState().message, lastSyncedAt: new Date().toISOString() });
}
async function syncFailure(error: unknown, trip: ActiveTrip | null, epoch: number) {
  if (epoch !== trackingGeneration) return;
  const status = (error as { response?: { status?: number } }).response?.status;
  const authAction = (error as { response?: { data?: { error?: { details?: { authAction?: string } } } } })
    .response?.data?.error?.details?.authAction;
  if (status === 403 && authAction === 'ACCEPT_LEGAL_TERMS') {
    await pauseTripTracking(trip ?? undefined);
    return;
  }
  if (status && [401, 403, 404].includes(status)) {
    await stopTripTracking(trip ?? undefined);
    if (trackingGeneration === epoch + 1 && useTrackingState.getState().rideId === null && !useTrackingState.getState().active) useTrackingState.setState({ message: 'Location sharing stopped because trip access changed.' });
  } else useTrackingState.setState({ message: 'Location sync unavailable. Check connection and permissions.' });
}
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (sharingSuspended) return;
  if (error) {
    useTrackingState.setState({ message: 'Background location is unavailable. Open the app and check location permissions.' });
    logClientEvent('warn', 'tracking.background.failed');
    return;
  }
  if (!data?.locations?.length) return;
  const epoch = trackingGeneration;
  let trip: ActiveTrip | null = null;
  try {
    trip = await owner();
    if (epoch !== trackingGeneration) return;
    if (!trip) { await stopTripTracking(); return; }
    if ((await Location.getForegroundPermissionsAsync()).status !== 'granted') { await stopTripTracking(trip); return; }
    const ride = await driverPortalApi.getRide(trip.rideId);
    if (epoch !== trackingGeneration) return;
    if (!isTrackableTrip(ride.status)) { await stopTripTracking(trip); return; }
    const latest = data.locations.reduce((a, b) => b.timestamp > a.timestamp ? b : a);
    await send(latest, trip, epoch);
  } catch (cause) { await syncFailure(cause, trip, epoch); }
});
export async function stopTripTracking(expectedTrip?: ActiveTrip) {
  const epoch = trackingGeneration;
  if (expectedTrip && (!sameTrip(await storedTrip(), expectedTrip) || epoch !== trackingGeneration)) return;
  const stoppedAt = ++trackingGeneration;
  sharingSuspended = true;
  lastUploadedTimestamp = 0;
  useTrackingState.setState({ rideId: null, active: false, message: 'Tracking is off', lastSyncedAt: null });
  try { await deleteSessionValue(KEY); }
  finally {
    // Secure-storage failure must not skip native GPS cleanup or allow a late upload.
    await nativeUpdate(async () => {
      if (stoppedAt === trackingGeneration && Platform.OS !== 'web' && await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK);
    });
  }
}
export async function pauseTripTracking(expectedTrip?: ActiveTrip) {
  const epoch = trackingGeneration;
  const trip = expectedTrip ?? await owner();
  if (!trip || epoch !== trackingGeneration) return;
  const pausedAt = ++trackingGeneration;
  sharingSuspended = true;
  useTrackingState.setState({
    rideId: trip.rideId,
    active: false,
    message: 'Location sharing is paused until you accept the current legal documents.',
  });
  await nativeUpdate(async () => {
    if (pausedAt === trackingGeneration && Platform.OS !== 'web' && await Location.hasStartedLocationUpdatesAsync(TASK)) {
      await Location.stopLocationUpdatesAsync(TASK);
    }
  });
}
export async function resumeTripTracking() {
  const trip = await owner();
  if (trip) await startTripTracking(trip);
}
export async function startTripTracking(trip: ActiveTrip) {
  if (Platform.OS === 'web') return;
  if (!await sessionMatches(trip)) {
    await stopTripTracking(trip);
    return;
  }
  const epoch = ++trackingGeneration;
  lastUploadedTimestamp = 0;
  const ride = await driverPortalApi.getRide(trip.rideId);
  if (epoch !== trackingGeneration || !isTrackableTrip(ride.status) || !await sessionMatches(trip)) return;
  const permission = await Location.requestForegroundPermissionsAsync();
  if (epoch !== trackingGeneration) return;
  if (permission.status !== 'granted') { await stopTripTracking(); useTrackingState.setState({ rideId: trip.rideId, active: false, message: 'Location permission is required for trip tracking.' }); return; }
  if (epoch !== trackingGeneration || !await sessionMatches(trip)) return;
  await setSessionValue(KEY, JSON.stringify(trip));
  if (epoch !== trackingGeneration) return;
  sharingSuspended = false;
  useTrackingState.setState({ rideId: trip.rideId, active: true, lastSyncedAt: null, message: 'Starting active trip location sharing.' });
  await refreshTripTracking();
  if (epoch !== trackingGeneration) return;

  let backgroundAllowed = false;
  try { backgroundAllowed = (await Location.requestBackgroundPermissionsAsync()).status === 'granted'; } catch { /* Foreground sharing remains available. */ }
  if (epoch !== trackingGeneration || !await sessionMatches(trip) || epoch !== trackingGeneration) return;
  if (!backgroundAllowed) {
    useTrackingState.setState({ message: 'Location sharing is active while the app is open. Allow background location in Settings to share while navigating.' });
  }
  if (backgroundAllowed) {
    try {
      await nativeUpdate(async () => {
        if (epoch !== trackingGeneration) return;
        if (!await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.startLocationUpdatesAsync(TASK, {
          accuracy: Location.Accuracy.Balanced, timeInterval: 30000, distanceInterval: 50,
          pausesUpdatesAutomatically: false, showsBackgroundLocationIndicator: true,
          foregroundService: { notificationTitle: 'Trip tracking active', notificationBody: 'Your location is shared for the current trip.' },
        });
      });
    } catch { if (epoch === trackingGeneration) useTrackingState.setState({ message: 'Tracking while app is open. Background tracking could not start.' }); }
  }
}
export async function refreshTripTracking() {
  if (sharingSuspended || foregroundBusy || Platform.OS === 'web') return;
  foregroundBusy = true;
  const epoch = trackingGeneration;
  let trip: ActiveTrip | null = null;
  try {
    trip = await owner();
    if (!trip) {
      const stored = await storedTrip();
      if (stored && epoch === trackingGeneration) await stopTripTracking(stored);
      return;
    }
    if (epoch !== trackingGeneration) return;
    const ride = await driverPortalApi.getRide(trip.rideId);
    if (epoch !== trackingGeneration) return;
    if (!isTrackableTrip(ride.status)) { await stopTripTracking(trip); return; }
    if ((await Location.getForegroundPermissionsAsync()).status !== 'granted') { await stopTripTracking(trip); return; }
    await send(await currentPosition(), trip, epoch);
  } catch (cause) { await syncFailure(cause, trip, epoch); }
  finally { foregroundBusy = false; }
}
