jest.mock('@components/TripDeliveryEvidence', () => ({TripDeliveryEvidence: () => null}));
jest.mock('@auth/AuthContext', () => ({ useAuth: () => ({
  hasPermission: (permission: string) => ['RIDER_PORTAL_TRIP_VIEW', 'RIDER_PORTAL_BOOKING_CANCEL',
    'GUARDIAN_PORTAL_TRIP_VIEW'].includes(permission),
}) }));
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import RiderRideDetailPage from '../../../app/(rider)/rides/[rideId]';
import GuardianRideDetailPage from '../../../app/(guardian)/rides/[rideId]';
import { Marker, Polyline } from 'react-native-maps';
import { riderPortalApi } from '@api/riderPortalApi';

let mockVisible = true;
jest.mock('@hooks/useTripScreenVisible', () => ({ useTripScreenVisible: () => mockVisible, foregroundTripRefreshOptions: jest.requireActual('@hooks/useTripScreenVisible').foregroundTripRefreshOptions }));
let mockParams: { rideId: string; track?: string } = { rideId: '10' };
jest.mock('expo-router', () => ({ useFocusEffect: (callback: () => void | (() => void)) => jest.requireActual('react').useEffect(() => mockVisible ? callback() : undefined, [callback, mockVisible]), useLocalSearchParams: () => mockParams, useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }) }));
jest.mock('@components/SupportContact', () => ({ SupportContact: () => null }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: 'Icon' }));
jest.mock('@api/riderPortalApi', () => ({ riderPortalApi: { getRide: jest.fn(), getRideLocationHistory: jest.fn().mockResolvedValue([]), getRideLocationSnapshot: jest.fn() } }));
const clients: QueryClient[] = [];
beforeEach(() => { jest.clearAllMocks(); jest.mocked(riderPortalApi.getRideLocationHistory).mockResolvedValue([]); mockVisible = true; mockParams = { rideId: '10' }; });
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); jest.useRealTimers(); });

it.each([
  ['rider', RiderRideDetailPage, 'COMPLETED', false],
  ['guardian', GuardianRideDetailPage, 'COMPLETED', false],
  ['rider', RiderRideDetailPage, 'CANCELLED', false],
  ['guardian', GuardianRideDetailPage, 'DROPPED_OFF', false],
  ['rider', RiderRideDetailPage, 'PICKED_UP', false],
  ['guardian', GuardianRideDetailPage, 'DRIVER_EN_ROUTE', true],
] as const)('%s tracking matches the %s trip lifecycle', async (_role, Page, status, active) => {
  jest.mocked(riderPortalApi.getRide).mockResolvedValue({ id: 10, rideNumber: 'TRIP-10', status, scheduledPickupAt: '2026-11-13T12:00:00', pickupAddress: 'Pickup', dropoffAddress: 'Destination' } as never);
  jest.mocked(riderPortalApi.getRideLocationSnapshot).mockResolvedValue(null);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><Page /></QueryClientProvider>);
  await screen.findByText('TRIP-10');
  if (active) {
    if (_role === 'guardian') {
      expect(screen.getByRole('button', { name: 'Track' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Refresh Tracking' })).toBeNull();
      expect(riderPortalApi.getRideLocationSnapshot).not.toHaveBeenCalled();
    } else {
      expect(screen.getByRole('button', { name: 'Refresh Tracking' })).toBeTruthy();
      await waitFor(() => expect(riderPortalApi.getRideLocationSnapshot).toHaveBeenCalledWith(10, expect.any(AbortSignal)));
    }
  } else {
    expect(screen.queryByRole('button', { name: 'Refresh Tracking' })).toBeNull();
    expect(screen.queryByText(/Location appears during an active trip/)).toBeNull();
    expect(riderPortalApi.getRideLocationSnapshot).not.toHaveBeenCalled();
  }
});

it('fetches and shows the assigned driver location map when a guardian taps Track', async () => {
  jest.mocked(riderPortalApi.getRideLocationHistory).mockResolvedValue([
    { latitude: 38.8977, longitude: -77.0365, capturedAt: '2026-11-20T00:00:30Z' },
    { latitude: 38.897, longitude: -77.036, capturedAt: '2026-11-20T00:00:00Z' },
  ] as never);
  jest.mocked(riderPortalApi.getRide).mockResolvedValue({ id: 10, rideNumber: 'TRIP-10', status: 'PICKED_UP', scheduledPickupAt: '2026-11-13T12:00:00', pickupAddress: 'Pickup', dropoffAddress: 'Destination' } as never);
  jest.mocked(riderPortalApi.getRideLocationSnapshot).mockResolvedValue({
    latitude: 38.8977,
    longitude: -77.0365,
    capturedAt: new Date().toISOString(),
  } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><GuardianRideDetailPage /></QueryClientProvider>);

  await screen.findByText('TRIP-10');
  expect(riderPortalApi.getRideLocationSnapshot).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'Track' }));
  expect(await screen.findByLabelText('Map showing the latest shared ride location')).toBeTruthy();
  expect(riderPortalApi.getRideLocationSnapshot).toHaveBeenCalledTimes(1);
  expect(await screen.findByLabelText('Rider and assigned driver')).toBeTruthy();
  await waitFor(() => expect(screen.UNSAFE_getByType(Polyline).props.coordinates).toHaveLength(2));
  expect(riderPortalApi.getRideLocationHistory).toHaveBeenCalledWith(10, expect.any(AbortSignal));
  expect(screen.queryByRole('button', { name: 'Show map' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Open in Maps' })).toBeNull();
  expect(screen.getByText(/Rider on board/)).toBeTruthy();
});

it('refreshes active tracking automatically, pauses while hidden, and stops after completion', async () => {
  jest.useFakeTimers(); mockParams = { rideId: '10', track: '1' };
  const ride = { id: 10, rideNumber: 'TRIP-10', status: 'PICKED_UP', scheduledPickupAt: '2026-11-13T12:00:00' };
  jest.mocked(riderPortalApi.getRide).mockResolvedValue(ride as never);
  jest.mocked(riderPortalApi.getRideLocationSnapshot)
    .mockResolvedValueOnce({ latitude: 38.9, longitude: -77, capturedAt: new Date().toISOString() } as never)
    .mockResolvedValue({ latitude: 38.91, longitude: -77.01, capturedAt: new Date().toISOString() } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } }); clients.push(client);
  const view = render(<QueryClientProvider client={client}><GuardianRideDetailPage /></QueryClientProvider>);
  await screen.findByLabelText('Rider and assigned driver');
  expect(view.UNSAFE_getByType(Marker).props.coordinate).toEqual({ latitude: 38.9, longitude: -77 });
  await act(async () => { await jest.advanceTimersByTimeAsync(90000); });
  expect(jest.mocked(riderPortalApi.getRideLocationSnapshot).mock.calls.length).toBeGreaterThan(1);
  expect(jest.mocked(riderPortalApi.getRide).mock.calls.length).toBeGreaterThan(1);
  fireEvent.press(screen.getByRole('button', { name: 'Refresh Tracking' }));
  await waitFor(() => expect(view.UNSAFE_getByType(Marker).props.coordinate).toEqual({ latitude: 38.91, longitude: -77.01 }));
  mockVisible = false;
  view.rerender(<QueryClientProvider client={client}><GuardianRideDetailPage /></QueryClientProvider>);
  const hiddenCalls = jest.mocked(riderPortalApi.getRideLocationSnapshot).mock.calls.length;
  await act(async () => { await jest.advanceTimersByTimeAsync(90000); });
  expect(riderPortalApi.getRideLocationSnapshot).toHaveBeenCalledTimes(hiddenCalls);
  mockVisible = true;
  view.rerender(<QueryClientProvider client={client}><GuardianRideDetailPage /></QueryClientProvider>);
  await waitFor(() => expect(riderPortalApi.getRideLocationSnapshot).toHaveBeenCalledTimes(hiddenCalls + 1));
  jest.mocked(riderPortalApi.getRide).mockResolvedValue({ ...ride, status: 'COMPLETED' } as never);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh Tracking' }).props.accessibilityState?.disabled).toBeFalsy());
  fireEvent.press(screen.getByRole('button', { name: 'Refresh Tracking' }));
  await waitFor(() => expect(screen.queryByTestId('ride-location-map')).toBeNull());
  const calls = jest.mocked(riderPortalApi.getRideLocationSnapshot).mock.calls.length;
  await act(async () => { await jest.advanceTimersByTimeAsync(45000); });
  expect(riderPortalApi.getRideLocationSnapshot).toHaveBeenCalledTimes(calls);
  expect(screen.queryByRole('button', { name: 'Track' })).toBeNull();
});
it('opens an embedded map without inventing a driver pin before the first GPS report', async () => {
  mockParams = { rideId: '10', track: '1' };
  jest.mocked(riderPortalApi.getRide).mockResolvedValue({ id: 10, rideNumber: 'TRIP-10', status: 'DRIVER_EN_ROUTE', scheduledPickupAt: '2026-11-13T12:00:00' } as never);
  jest.mocked(riderPortalApi.getRideLocationSnapshot).mockResolvedValue(null);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } }); clients.push(client);
  const view = render(<QueryClientProvider client={client}><GuardianRideDetailPage /></QueryClientProvider>);
  expect(await screen.findByTestId('ride-location-map')).toBeTruthy();
  expect(view.UNSAFE_queryByType(Marker)).toBeNull();
  expect(screen.getByText(/Waiting for the driver’s first location update/)).toBeTruthy();
});

it.each([RiderRideDetailPage, GuardianRideDetailPage])('rejects malformed trip links before requesting private data', Page => {
  mockParams = { rideId: '-10' };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><Page /></QueryClientProvider>);
  expect(screen.getByText('This trip link is invalid. Open a trip from your list.')).toBeTruthy();
  expect(riderPortalApi.getRide).not.toHaveBeenCalled();
});


it.each([GuardianRideDetailPage])('keeps the map mounted while opening and closing full trip details', async Page => {
  mockParams = { rideId: '10', track: '1' };
  jest.mocked(riderPortalApi.getRide).mockResolvedValue({ id: 10, rideNumber: 'TRIP-10', status: 'PICKED_UP', riderName: 'Olivia Parker', driverName: 'Mason Sullivan', scheduledPickupAt: '2026-11-13T12:00:00', pickupAddress: 'Pickup', dropoffAddress: 'Destination' } as never);
  jest.mocked(riderPortalApi.getRideLocationSnapshot).mockResolvedValue(null);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><Page /></QueryClientProvider>);
  const map = await screen.findByTestId('ride-location-map');
  expect(screen.getByText('Rider: Olivia Parker · Driver: Mason Sullivan')).toBeTruthy();
  expect(screen.queryByText('Destination')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'View trip details' }));
  expect(screen.getByText('Destination')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByText('Destination')).toBeNull();
  expect(screen.getByTestId('ride-location-map')).toBe(map);
});

it('shows rider trip details without a map or location requests', async () => {
  jest.mocked(riderPortalApi.getRide).mockResolvedValue({ id: 10, rideNumber: 'TRIP-10', status: 'PICKED_UP', scheduledPickupAt: '2026-11-13T12:00:00', dropoffAddress: 'Destination' } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  render(<QueryClientProvider client={client}><RiderRideDetailPage /></QueryClientProvider>);
  expect(await screen.findByText('Destination')).toBeTruthy();
  expect(screen.queryByTestId('ride-location-map')).toBeNull();
  expect(riderPortalApi.getRideLocationSnapshot).not.toHaveBeenCalled();
  expect(riderPortalApi.getRideLocationHistory).not.toHaveBeenCalled();
});

it('dismisses the guardian trip sheet on route blur and leaves it closed on return', async () => {
  mockParams = { rideId: '10', track: '1' };
  jest.mocked(riderPortalApi.getRide).mockResolvedValue({ id: 10, rideNumber: 'TRIP-10', status: 'PICKED_UP', scheduledPickupAt: '2026-11-13T12:00:00', dropoffAddress: 'Destination' } as never);
  jest.mocked(riderPortalApi.getRideLocationSnapshot).mockResolvedValue(null);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  const view = render(<QueryClientProvider client={client}><GuardianRideDetailPage /></QueryClientProvider>);
  fireEvent.press(await screen.findByRole('button', { name: 'View trip details' }));
  expect(screen.getByText('Destination')).toBeTruthy();
  mockVisible = false;
  view.rerender(<QueryClientProvider client={client}><GuardianRideDetailPage /></QueryClientProvider>);
  expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
  mockVisible = true;
  view.rerender(<QueryClientProvider client={client}><GuardianRideDetailPage /></QueryClientProvider>);
  expect(screen.queryByText('Destination')).toBeNull();
  expect(screen.getByTestId('ride-location-map')).toBeTruthy();
});

it('opens the live map from a rider tracking link', async () => {
  mockParams = { rideId: '10', track: '1' };
  jest.mocked(riderPortalApi.getRide).mockResolvedValue({ id: 10, rideNumber: 'TRIP-10', status: 'PICKED_UP', scheduledPickupAt: '2026-11-13T12:00:00' } as never);
  jest.mocked(riderPortalApi.getRideLocationSnapshot).mockResolvedValue({ latitude: 38.9, longitude: -77, capturedAt: new Date().toISOString() } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } }); clients.push(client);
  render(<QueryClientProvider client={client}><RiderRideDetailPage /></QueryClientProvider>);
  expect(await screen.findByLabelText('Rider and assigned driver')).toBeTruthy();
  expect(riderPortalApi.getRideLocationSnapshot).toHaveBeenCalledWith(10, expect.any(AbortSignal));
  expect(screen.getByRole('button', { name: 'View trip details' })).toBeTruthy();
});

it('keeps a guardian map mounted when trip status refresh fails and pauses location requests', async () => {
  mockParams = { rideId: '10', track: '1' };
  jest.mocked(riderPortalApi.getRide).mockResolvedValue({ id: 10, rideNumber: 'TRIP-10', status: 'PICKED_UP', scheduledPickupAt: '2026-11-13T12:00:00' } as never);
  jest.mocked(riderPortalApi.getRideLocationSnapshot).mockResolvedValue({ latitude: 38.9, longitude: -77, capturedAt: new Date().toISOString() } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } }); clients.push(client);
  render(<QueryClientProvider client={client}><GuardianRideDetailPage /></QueryClientProvider>);
  await screen.findByLabelText('Rider and assigned driver');
  const map = screen.getByTestId('ride-location-map');
  jest.mocked(riderPortalApi.getRide).mockRejectedValue(new Error('Offline'));
  await act(async () => { await client.refetchQueries({ queryKey: ['guardian-ride-detail', '10'] }); });
  await waitFor(() => expect(client.getQueryCache().find({ queryKey: ['guardian-ride-location', '10'] })?.isActive()).toBe(false));
  expect(screen.getByTestId('ride-location-map')).toBe(map);
  expect(screen.queryByText('We couldn’t load this')).toBeNull();
  expect(screen.getByRole('button', { name: 'View trip details' })).toBeTruthy();
  expect(client.getQueryCache().find({ queryKey: ['guardian-ride-location', '10'] })?.isActive()).toBe(false);
});

it('keeps a rider cancellation draft through a failed background refresh', async () => {
  jest.mocked(riderPortalApi.getRide).mockResolvedValue({ id: 10, rideNumber: 'TRIP-10', status: 'ASSIGNED', scheduledPickupAt: '2026-11-13T12:00:00' } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } }); clients.push(client);
  render(<QueryClientProvider client={client}><RiderRideDetailPage /></QueryClientProvider>);
  fireEvent.changeText(await screen.findByLabelText('Cancellation reason'), 'Appointment rescheduled');
  jest.mocked(riderPortalApi.getRide).mockRejectedValue(new Error('Offline'));
  await act(async () => { await client.refetchQueries({ queryKey: ['rider-ride', '10'] }); });
  expect(await screen.findByText('Updates are unavailable. Showing the last loaded information.')).toBeTruthy();
  expect(screen.getByLabelText('Cancellation reason')).toHaveProp('value', 'Appointment rescheduled');
});
