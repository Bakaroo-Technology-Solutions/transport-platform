import React from 'react';
import { RefreshControl, Text } from 'react-native';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GuardianHomeScreen, PassengerTripHomeScreen } from './GuardianHomeScreen';
import { riderPortalApi, type RiderPortalRideRecord } from '@api/riderPortalApi';

const mockPush = jest.fn();
let mockVisible = true;
let mockPermissions = ['GUARDIAN_PORTAL_TRIP_VIEW', 'GUARDIAN_PORTAL_LINKED_RIDER_VIEW', 'GUARDIAN_PORTAL_BILLING_VIEW'];
let mockRole = 'ROLE_GUARDIAN';
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@hooks/useTripScreenVisible', () => ({ useTripScreenVisible: () => mockVisible, foregroundTripRefreshOptions: { retry: false, refetchInterval: false } }));
jest.mock('@auth/AuthContext', () => ({ useAuth: () => ({
  session: { identity: { id: 7, firstName: 'Taylor', tenantId: 'tenant-a', roles: [mockRole], effectivePermissions: mockPermissions } },
  hasPermission: (permission: string) => mockPermissions.includes(permission),
}) }));
jest.mock('@expo/vector-icons', () => ({ MaterialCommunityIcons: 'Icon' }));
jest.mock('@api/riderPortalApi', () => ({ riderPortalApi: { searchRides: jest.fn(), getDashboard: jest.fn() } }));
const clients: QueryClient[] = [];
function ride(id: number, riderName: string, status: string): RiderPortalRideRecord {
  return { id, riderName, status, rideNumber: `TRIP-${id}`, scheduledPickupAt: '2020-01-01T10:00:00' } as RiderPortalRideRecord;
}
const active = [ride(1, 'Mariam', 'PICKED_UP'), ride(2, 'Yonas', 'DRIVER_EN_ROUTE'), ride(3, 'Selam', 'ARRIVED')];
beforeEach(() => {
  jest.clearAllMocks(); mockVisible = true;
  mockRole = 'ROLE_GUARDIAN';
  mockPermissions = ['GUARDIAN_PORTAL_TRIP_VIEW', 'GUARDIAN_PORTAL_LINKED_RIDER_VIEW', 'GUARDIAN_PORTAL_BILLING_VIEW'];
  jest.mocked(riderPortalApi.searchRides).mockImplementation(async params => ({
    items: params?.status ? active.filter(item => item.status === params.status) : [],
    page: Number(params?.page ?? 0), totalPages: 1, totalElements: 1, size: 20,
  }));
});
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); });
function open(role?: 'rider') {
  if (role === 'rider') {
    mockRole = 'ROLE_RIDER';
    mockPermissions = ['RIDER_PORTAL_TRIP_VIEW', 'RIDER_PORTAL_ARRIVAL_CONFIRM'];
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}>{role ? <PassengerTripHomeScreen role={role} /> : <GuardianHomeScreen />}</QueryClientProvider>);
}
it('puts every active linked rider before upcoming trips with a direct live-map action', async () => {
  open();
  for (const item of active) {
    const button = await screen.findByRole('button', { name: `Track ${item.riderName} trip ${item.rideNumber}` });
    fireEvent.press(button);
    expect(mockPush).toHaveBeenLastCalledWith(`/(guardian)/rides/${item.id}?track=1`);
  }
  const rendered = screen.UNSAFE_getAllByType(Text).map(node => typeof node.props.children === 'string' ? node.props.children : '').join('|');
  expect(rendered.indexOf('Active rides')).toBeLessThan(rendered.indexOf('Next trip'));
  expect(rendered.indexOf('Mariam')).toBeLessThan(rendered.indexOf('Next trip'));
  expect(riderPortalApi.getDashboard).not.toHaveBeenCalled();
  for (const item of active) expect(riderPortalApi.searchRides).toHaveBeenCalledWith({ status: item.status, page: 0, size: 20, sortBy: 'scheduledPickupAt', sortDirection: 'ASC' }, expect.any(AbortSignal));
});
it('loads additional active pages and deduplicates trips that move between statuses', async () => {
  jest.mocked(riderPortalApi.searchRides).mockImplementation(async params => ({
    items: params?.status === 'PICKED_UP' ? Number(params.page) === 0 ? [active[0]] : [active[0], ride(4, 'Additional rider', 'PICKED_UP')] : [],
    page: Number(params?.page ?? 0), totalPages: params?.status === 'PICKED_UP' ? 2 : 0, totalElements: 2, size: 20,
  }));
  open();
  fireEvent.press(await screen.findByRole('button', { name: 'Load more active rides' }));
  await screen.findByRole('button', { name: 'Track Additional rider trip TRIP-4' });
  expect(screen.getAllByRole('button', { name: 'Track Mariam trip TRIP-1' })).toHaveLength(1);
  expect(riderPortalApi.searchRides).toHaveBeenCalledWith(expect.objectContaining({ status: 'PICKED_UP', page: 1 }), expect.any(AbortSignal));
});
it('keeps tracking available when the separate upcoming-trip request fails', async () => {
  const original = jest.mocked(riderPortalApi.searchRides).getMockImplementation()!;
  jest.mocked(riderPortalApi.searchRides).mockImplementation(params => ['DRIVER_EN_ROUTE','ARRIVED','PICKED_UP'].includes(String(params?.status)) ? original(params) : Promise.reject(new Error('Unavailable')));
  open();
  await screen.findByRole('button', { name: 'Track Mariam trip TRIP-1' });
  expect(await screen.findByRole('button', { name: 'Retry trips' })).toBeTruthy();
});
it('offers retry rather than an empty-state claim when active rides fail to load', async () => {
  jest.mocked(riderPortalApi.searchRides).mockRejectedValue(new Error('Unavailable'));
  open();
  await screen.findByRole('button', { name: 'Retry active rides' });
  expect(screen.queryByText('No active rides right now.')).toBeNull();
});
it('does not query rides while the guardian home screen is out of view', async () => {
  mockVisible = false;
  open();
  await act(async () => {});
  expect(riderPortalApi.searchRides).not.toHaveBeenCalled();
});
it('does not issue protected trip queries when effective permission is absent', async () => {
  mockPermissions = ['GUARDIAN_PORTAL_LINKED_RIDER_VIEW'];
  open();
  await act(async () => {});
  expect(riderPortalApi.searchRides).not.toHaveBeenCalled();
});
it('keeps arrival confirmation separate from active tracking', async () => {
  const original = jest.mocked(riderPortalApi.searchRides).getMockImplementation()!;
  jest.mocked(riderPortalApi.searchRides).mockImplementation(params => params?.status !== 'DROPPED_OFF' ? original(params) : Promise.resolve({ items: [ride(5, 'Delivered rider', 'DROPPED_OFF')], page: 0, totalPages: 1, totalElements: 1, size: 20 }));
  open();
  fireEvent.press(await screen.findByRole('button', { name: 'Review delivery' }));
  expect(mockPush).toHaveBeenLastCalledWith('/(guardian)/rides/5');
  expect(screen.queryByRole('button', { name: 'Track Delivered rider trip TRIP-5' })).toBeNull();
});

it('gives riders direct tracking and arrival review without guardian-only actions', async () => {
  const original = jest.mocked(riderPortalApi.searchRides).getMockImplementation()!;
  jest.mocked(riderPortalApi.searchRides).mockImplementation(params => params?.status !== 'DROPPED_OFF' ? original(params) : Promise.resolve({ items: [ride(5, 'Taylor', 'DROPPED_OFF')], page: 0, totalPages: 1, totalElements: 1, size: 20 }));
  open('rider');
  fireEvent.press(await screen.findByRole('button', { name: 'View trip details TRIP-1' }));
  expect(mockPush).toHaveBeenLastCalledWith('/(rider)/rides/1');
  fireEvent.press(await screen.findByRole('button', { name: 'Review delivery' }));
  expect(mockPush).toHaveBeenLastCalledWith('/(rider)/rides/5');
  expect(screen.queryByText('Linked riders')).toBeNull();
  expect(riderPortalApi.getDashboard).not.toHaveBeenCalled();
});

it('keeps tracking visible after a failed background update without activating pull-to-refresh', async () => {
  const view = open();
  await screen.findByRole('button', { name: 'Track Mariam trip TRIP-1' });
  const client = clients[clients.length - 1];
  jest.mocked(riderPortalApi.searchRides).mockImplementation(() => new Promise(() => {}));
  let refresh!: Promise<void>;
  act(() => { refresh = client.refetchQueries({ queryKey: ['guardian-active-rides'] }); });
  expect(view.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(false);
  expect(screen.getByRole('button', { name: 'Track Mariam trip TRIP-1' })).toBeTruthy();
  // All three active status requests must settle before the combined query rejects.
  // Replace pending requests with a single immediately rejected query for the failure check.
  await act(async () => { await client.cancelQueries({ queryKey: ['guardian-active-rides'] }); await refresh; });
  jest.mocked(riderPortalApi.searchRides).mockRejectedValue(new Error('Offline'));
  await act(async () => { await client.refetchQueries({ queryKey: ['guardian-active-rides'] }); });
  expect(await screen.findByText(/Live updates unavailable/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Track Mariam trip TRIP-1' })).toBeTruthy();
  expect(view.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(false);
});

it('opens map-free rider details with an accurate action and hint', async () => {
  open('rider');
  const button = await screen.findByRole('button', { name: 'View trip details TRIP-1' });
  expect(button.props.accessibilityHint).toBe('Opens the trip’s status, schedule, route, and driver details');
  expect(screen.queryByRole('button', { name: 'Track Mariam trip TRIP-1' })).toBeNull();
  fireEvent.press(button);
  expect(mockPush).toHaveBeenLastCalledWith('/(rider)/rides/1');
});
