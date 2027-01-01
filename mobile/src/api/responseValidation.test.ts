import { apiClient } from './client';
import { riderPortalApi } from './riderPortalApi';
import { driverPortalApi } from './driverPortalApi';
import { tripEvidenceApi } from './tripEvidenceApi';
import { tokens } from './responseValidation';
import type { AxiosAdapter } from 'axios';
import axios from 'axios';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { apiBaseUrl: 'https://example.test/api' } } } }));
jest.mock('@auth/sessionStorage', () => ({ getSessionValue: jest.fn().mockResolvedValue(null) }));
const originalAdapter = apiClient.defaults.adapter;
const adapter = jest.fn();
beforeEach(() => { adapter.mockReset(); apiClient.defaults.adapter = adapter as AxiosAdapter; });
afterEach(() => { apiClient.defaults.adapter = originalAdapter; });
function respond(data: unknown) { adapter.mockImplementation(async config => ({ config, data: { success: true, data }, status: 200, statusText: 'OK', headers: {} })); }

it('rejects corrupt list entries before the trip list can render them', async () => {
  respond({ items: [null], page: 0, totalPages: 1, totalElements: 1, size: 20 });
  await expect(riderPortalApi.searchRides()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
});
it('rejects missing milestone collections instead of claiming completion readiness', async () => {
  respond({ milestones: null, canConfirm: true, readyToComplete: true });
  await expect(tripEvidenceApi.get(1, true)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
});
it('allows an unavailable location and rejects malformed history', async () => {
  respond(null);
  expect(await riderPortalApi.getRideLocationSnapshot(1)).toBeNull();
  respond([null]);
  await expect(riderPortalApi.getRideLocationHistory(1)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
});
it('does not reject a valid manifest just because a summary count is omitted', async () => {
  respond({ id: 1, routeCode: 'RT-1', routeName: 'Assigned route', status: 'PLANNED', routeDate: '2026-12-12', stops: [] });
  expect((await driverPortalApi.getRoute(1)).stops).toEqual([]);
});
it('rejects malformed invoice detail lines', async () => {
  respond({ id: 1, invoiceNumber: 'INV-1', invoiceDate: '2026-12-12', currency: 'USD', status: 'PAID', balanceDue: 0, totalAmount: 10, amountPaid: 10, lines: null });
  await expect(riderPortalApi.invoiceDetail(1)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
});
it('does not dispatch a cancelled read request', async () => {
  const controller = new AbortController(); controller.abort();
  const error = await driverPortalApi.getRide(1, controller.signal).catch(cause => cause);
  expect(axios.isCancel(error)).toBe(true);
  expect(adapter).not.toHaveBeenCalled();
});
it('rejects auth responses that omit authoritative effective permissions', () => {
  const response = {
    accessToken: 'access', refreshToken: 'refresh', tokenType: 'Bearer', expiresInSeconds: 900,
    user: {
      id: 1,
      email: 'rider@example.test',
      firstName: 'Taylor',
      lastName: 'Reed',
      tenantId: 'tenant-a',
      status: 'ACTIVE',
      roles: ['ROLE_RIDER'],
      mustChangePassword: false,
    },
  };
  expect(tokens(response)).toBe(false);
  expect(tokens({ ...response, user: { ...response.user, effectivePermissions: ['RIDER_PORTAL_TRIP_VIEW'] } })).toBe(true);
});
