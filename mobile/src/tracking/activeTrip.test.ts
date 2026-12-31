import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { waitFor } from '@testing-library/react-native';
import { driverPortalApi } from '@api/driverPortalApi';
import { pauseTripTracking, resumeTripTracking, startTripTracking, stopTripTracking, refreshTripTracking, useTrackingState } from './activeTrip';
const mockStorage = new Map<string, string>();
let mockDeleteFailure = false;
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('expo-location', () => ({ Accuracy: { Balanced: 3 }, requestForegroundPermissionsAsync: jest.fn(), requestBackgroundPermissionsAsync: jest.fn(), getForegroundPermissionsAsync: jest.fn(), hasStartedLocationUpdatesAsync: jest.fn(), startLocationUpdatesAsync: jest.fn(), stopLocationUpdatesAsync: jest.fn(), getCurrentPositionAsync: jest.fn() }));
jest.mock('@api/client', () => ({ SESSION_KEY: 'auth_session' }));
jest.mock('@auth/sessionStorage', () => ({ getSessionValue: async (key: string) => mockStorage.get(key) ?? null, setSessionValue: async (key: string, value: string) => { mockStorage.set(key, value); }, deleteSessionValue: async (key: string) => { if (mockDeleteFailure) throw new Error('Storage unavailable'); mockStorage.delete(key); } }));
jest.mock('@api/driverPortalApi', () => ({ driverPortalApi: { getRide: jest.fn(), captureRideLocationSnapshot: jest.fn() } }));
const backgroundTask = jest.mocked(TaskManager.defineTask).mock.calls[0][1];
const trip = { rideId: 10, tenantId: 'tenant-a', userId: 7 };
const position = { coords: { latitude: 42, longitude: -71, accuracy: 5, speed: 2, heading: 90 }, timestamp: Date.now() } as Location.LocationObject;
beforeEach(async () => {
  jest.resetAllMocks(); mockStorage.clear(); mockDeleteFailure = false;
  jest.mocked(Location.hasStartedLocationUpdatesAsync).mockResolvedValue(true);
  jest.mocked(Location.stopLocationUpdatesAsync).mockResolvedValue(undefined);
  await stopTripTracking();
  mockStorage.set('auth_session', JSON.stringify({
    accessToken: 'access-token', refreshToken: 'refresh-token', tokenType: 'Bearer', expiresInSeconds: 3600,
    identity: { id: 7, tenantId: 'tenant-a', email: 'driver@example.test', firstName: null, lastName: null,
      status: 'ACTIVE', roles: ['ROLE_DRIVER'], mustChangePassword: false, effectivePermissions: ['DRIVER_PORTAL_RIDE_STATUS_UPDATE'] },
  }));
  jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ status: 'granted' } as Location.LocationPermissionResponse);
  jest.mocked(Location.requestBackgroundPermissionsAsync).mockResolvedValue({ status: 'granted' } as Location.LocationPermissionResponse);
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ status: 'granted' } as Location.LocationPermissionResponse);
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue(position);
  jest.mocked(driverPortalApi.getRide).mockResolvedValue({ status: 'PICKED_UP' } as never);
  jest.mocked(driverPortalApi.captureRideLocationSnapshot).mockResolvedValue(null);
});
it('stops sharing immediately when the ride is dropped off', async () => {
  await startTripTracking(trip);
  expect(driverPortalApi.captureRideLocationSnapshot).toHaveBeenCalledTimes(1);
  jest.mocked(driverPortalApi.getRide).mockResolvedValue({ status: 'DROPPED_OFF' } as never);
  await refreshTripTracking();
  expect(useTrackingState.getState().active).toBe(false);
  expect(mockStorage.has('active-trip-tracking')).toBe(false);
  expect(driverPortalApi.captureRideLocationSnapshot).toHaveBeenCalledTimes(1);
});
it('does not stop a different current trip when historical trip details are opened', async () => {
  await startTripTracking(trip);
  await stopTripTracking({ ...trip, rideId: 99 });
  expect(useTrackingState.getState().active).toBe(true);
  expect(JSON.parse(mockStorage.get('active-trip-tracking')!).rideId).toBe(10);
});
it('does not upload a late GPS result after tracking has been stopped', async () => {
  let resolvePosition!: (value: Location.LocationObject) => void;
  jest.mocked(Location.getCurrentPositionAsync).mockReturnValueOnce(new Promise(resolve => { resolvePosition = resolve; }));
  const starting = startTripTracking(trip);
  await waitFor(() => expect(Location.getCurrentPositionAsync).toHaveBeenCalled());
  await stopTripTracking();
  resolvePosition(position); await starting;
  expect(driverPortalApi.captureRideLocationSnapshot).not.toHaveBeenCalled();
  expect(useTrackingState.getState().active).toBe(false);
});
it('stops foreground sharing when access to the assignment is revoked', async () => {
  await startTripTracking(trip);
  jest.mocked(driverPortalApi.getRide).mockRejectedValue({ response: { status: 403 } });
  await refreshTripTracking();
  expect(useTrackingState.getState().active).toBe(false);
  expect(mockStorage.has('active-trip-tracking')).toBe(false);
});
it('stops native tracking when the effective trip-update permission is revoked', async () => {
  await startTripTracking(trip);
  const session = JSON.parse(mockStorage.get('auth_session')!);
  session.identity.effectivePermissions = [];
  mockStorage.set('auth_session', JSON.stringify(session));
  await refreshTripTracking();
  expect(useTrackingState.getState().active).toBe(false);
  expect(mockStorage.has('active-trip-tracking')).toBe(false);
  expect(Location.stopLocationUpdatesAsync).toHaveBeenCalled();
});
it('pauses location sharing for required legal acceptance without deleting the active trip', async () => {
  await startTripTracking(trip);
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue({ ...position, timestamp: position.timestamp + 1 });
  jest.mocked(driverPortalApi.captureRideLocationSnapshot).mockRejectedValueOnce({
    response: { status: 403, data: { error: { details: { authAction: 'ACCEPT_LEGAL_TERMS' } } } },
  });

  await refreshTripTracking();

  expect(useTrackingState.getState()).toMatchObject({
    rideId: trip.rideId,
    active: false,
    message: 'Location sharing is paused until you accept the current legal documents.',
  });
  expect(mockStorage.has('active-trip-tracking')).toBe(true);
  expect(Location.stopLocationUpdatesAsync).toHaveBeenCalled();
});
it('resumes a consent-paused active trip after acceptance', async () => {
  await startTripTracking(trip);
  await pauseTripTracking(trip);
  jest.mocked(Location.hasStartedLocationUpdatesAsync).mockResolvedValue(false);
  jest.mocked(Location.startLocationUpdatesAsync).mockResolvedValue(undefined);

  await resumeTripTracking();

  expect(useTrackingState.getState()).toMatchObject({ rideId: trip.rideId, active: true });
  expect(mockStorage.has('active-trip-tracking')).toBe(true);
  expect(Location.startLocationUpdatesAsync).toHaveBeenCalled();
});
it('does not start location sharing without foreground permission', async () => {
  jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({ status: 'denied' } as Location.LocationPermissionResponse);
  await startTripTracking(trip);
  expect(driverPortalApi.captureRideLocationSnapshot).not.toHaveBeenCalled();
  expect(mockStorage.has('active-trip-tracking')).toBe(false);
});

it('uploads the first foreground location before requesting background permission', async () => {
  await startTripTracking(trip);
  expect(driverPortalApi.captureRideLocationSnapshot).toHaveBeenCalledTimes(1);
  expect(jest.mocked(Location.getCurrentPositionAsync).mock.invocationCallOrder[0])
    .toBeLessThan(jest.mocked(Location.requestBackgroundPermissionsAsync).mock.invocationCallOrder[0]);
});

it('stops a native background callback when assignment access has been revoked', async () => {
  await startTripTracking(trip);
  jest.mocked(driverPortalApi.captureRideLocationSnapshot).mockClear();
  jest.mocked(driverPortalApi.getRide).mockRejectedValue({ response: { status: 403 } });
  await backgroundTask({ data: { locations: [position] }, error: null } as never);
  expect(driverPortalApi.captureRideLocationSnapshot).not.toHaveBeenCalled();
  expect(mockStorage.has('active-trip-tracking')).toBe(false);
  expect(useTrackingState.getState().active).toBe(false);
});

it('normalizes unavailable iOS speed and heading instead of rejecting valid coordinates', async () => {
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue({ ...position, coords: { ...position.coords, speed: -1, heading: -1 } });
  await startTripTracking(trip);
  expect(driverPortalApi.captureRideLocationSnapshot).toHaveBeenCalledWith(10, expect.objectContaining({ latitude: 42, longitude: -71, speedMps: null, headingDegrees: null }));
});

it.each([
  { ...position, timestamp: Date.now() - 300000 },
  { ...position, timestamp: NaN },
  { ...position, coords: { ...position.coords, latitude: 91 } },
])('does not upload stale or invalid native locations', async sample => {
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue(sample);
  await startTripTracking(trip);
  expect(driverPortalApi.captureRideLocationSnapshot).not.toHaveBeenCalled();
});

it('surfaces native background errors without logging SDK details', async () => {
  await startTripTracking(trip);
  await backgroundTask({ data: null, error: { message: 'private native details' } } as never);
  expect(useTrackingState.getState().message).toContain('Background location is unavailable');
});

it('ignores duplicate and out-of-order background samples', async () => {
  await startTripTracking(trip);
  await backgroundTask({ data: { locations: [position, { ...position, timestamp: position.timestamp - 1000 }] }, error: null } as never);
  expect(driverPortalApi.captureRideLocationSnapshot).toHaveBeenCalledTimes(1);
});

it('releases foreground polling after a GPS timeout and ignores the late result', async () => {
  jest.useFakeTimers();
  try {
    let finish!: (value: Location.LocationObject) => void;
    jest.mocked(Location.getCurrentPositionAsync).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const starting = startTripTracking(trip);
    await jest.advanceTimersByTimeAsync(20000);
    await starting;
    expect(driverPortalApi.captureRideLocationSnapshot).not.toHaveBeenCalled();
    finish(position);
    await Promise.resolve();
    expect(driverPortalApi.captureRideLocationSnapshot).not.toHaveBeenCalled();
    await refreshTripTracking();
    expect(driverPortalApi.captureRideLocationSnapshot).toHaveBeenCalledTimes(1);
  } finally { jest.useRealTimers(); }
});

it('stops native updates and rejects late background uploads even if secure deletion fails', async () => {
  await startTripTracking(trip);
  jest.mocked(Location.stopLocationUpdatesAsync).mockClear();
  jest.mocked(driverPortalApi.captureRideLocationSnapshot).mockClear();
  mockDeleteFailure = true;
  try {
    await expect(stopTripTracking()).rejects.toThrow('Storage unavailable');
    expect(Location.stopLocationUpdatesAsync).toHaveBeenCalledTimes(1);
    await backgroundTask({ data: { locations: [{ ...position, timestamp: Date.now() }] }, error: null, executionInfo: {} } as never);
    expect(driverPortalApi.captureRideLocationSnapshot).not.toHaveBeenCalled();
    expect(useTrackingState.getState().active).toBe(false);
  } finally { mockDeleteFailure = false; }
});

it('does not upload a background fix after location permission is revoked', async () => {
  await startTripTracking(trip);
  jest.mocked(driverPortalApi.captureRideLocationSnapshot).mockClear();
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ status: 'denied' } as Location.LocationPermissionResponse);
  await backgroundTask({ data: { locations: [{ ...position, timestamp: Date.now() }] }, error: null, executionInfo: {} } as never);
  expect(driverPortalApi.captureRideLocationSnapshot).not.toHaveBeenCalled();
  expect(mockStorage.has('active-trip-tracking')).toBe(false);
});
