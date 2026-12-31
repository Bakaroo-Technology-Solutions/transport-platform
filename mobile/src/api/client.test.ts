import axios, { AxiosError, type InternalAxiosRequestConfig, type AxiosAdapter } from 'axios';
import { apiClient, invalidateSessionRequests, onLegalConsentRequired, retryAfterDelay, unwrapResponse } from './client';
import { getSessionValue } from '../auth/sessionStorage';
import { Platform } from 'react-native';
jest.mock('expo-constants',()=>({__esModule:true,default:{expoConfig:{extra:{apiBaseUrl:'https://example.test/api'}}}}));
jest.mock('../auth/sessionStorage',()=>({getSessionValue:jest.fn(),setSessionValue:jest.fn(),deleteSessionValue:jest.fn()}));
const originalAdapter=apiClient.defaults.adapter;
const originalPlatform = Platform.OS;
function storedSession(id: number, tenantId: string) {
  return JSON.stringify({
    accessToken: `access-${id}`, refreshToken: `refresh-${id}`, tokenType: 'Bearer', expiresInSeconds: 3600,
    identity: { id, tenantId, email: `user-${id}@example.test`, firstName: null, lastName: null, status: 'ACTIVE',
      roles: ['ROLE_DRIVER'], mustChangePassword: false, effectivePermissions: ['DRIVER_PORTAL_ASSIGNMENT_VIEW'] },
  });
}
afterEach(()=>{Platform.OS=originalPlatform;apiClient.defaults.adapter=originalAdapter;jest.restoreAllMocks();invalidateSessionRequests();});
it.each(['ios', 'android', 'web'] as const)('identifies the %s runtime correctly for login', async platform => {
  Platform.OS = platform;
  let captured!: InternalAxiosRequestConfig;
  apiClient.defaults.adapter = (async config => {
    captured = config;
    return { config, data: { success: true }, status: 200, statusText: 'OK', headers: {} };
  }) as AxiosAdapter;
  await apiClient.post('/v1/auth/login', { email: 'sample@example.test', password: 'sample-test-password' });
  expect(captured.headers.get('X-Client-Platform')).toBe(platform === 'web' ? 'web' : 'mobile');
});
it('does not refresh or replay a previous account’s request after an account change',async()=>{
  jest.mocked(getSessionValue).mockResolvedValue(storedSession(1, 'a'));
  const refresh=jest.spyOn(axios,'post');let rejectRequest!: (error:Error)=>void;let config!:InternalAxiosRequestConfig;
  let started!:()=>void;const ready=new Promise<void>(resolve=>{started=resolve;});
  const adapter=jest.fn((request:InternalAxiosRequestConfig)=>{config=request;started();return new Promise((_,reject)=>{rejectRequest=reject;});});
  apiClient.defaults.adapter=adapter as AxiosAdapter;
  const request=apiClient.get('/portal/driver/rides/1');const assertion=expect(request).rejects.toThrow('expired');
  await ready;invalidateSessionRequests();
  jest.mocked(getSessionValue).mockResolvedValue(storedSession(2, 'b'));
  rejectRequest(new AxiosError('expired','ERR_BAD_REQUEST',config,undefined,{status:401,statusText:'Unauthorized',headers:{},config,data:{}}));
  await assertion;expect(adapter).toHaveBeenCalledTimes(1);expect(refresh).not.toHaveBeenCalled();
});
it('discards a successful response after the account changes', async () => {
  jest.mocked(getSessionValue).mockResolvedValue(storedSession(1, 'a'));
  let finish!: (value: unknown) => void;
  let started!: () => void;
  const ready = new Promise<void>(resolve => { started = resolve; });
  apiClient.defaults.adapter = ((config: InternalAxiosRequestConfig) => new Promise(resolve => {
    finish = data => resolve({ config, data, status: 200, statusText: 'OK', headers: {} }); started();
  })) as AxiosAdapter;
  const request = apiClient.get('/portal/rider/rides');
  const assertion = expect(request).rejects.toThrow('The account changed.');
  await ready; invalidateSessionRequests(); finish({ riders: ['tenant-a-private-data'] });
  await assertion;
});
it('does not send a request if account ownership changes during secure-storage access', async () => {
  let complete!: (value: string) => void;
  let started!: () => void;
  const ready = new Promise<void>(resolve => { started = resolve; });
  jest.mocked(getSessionValue).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; started(); }));
  const adapter = jest.fn(); apiClient.defaults.adapter = adapter as AxiosAdapter;
  const request = apiClient.post('/portal/driver/rides/1/actions');
  const assertion = expect(request).rejects.toThrow('The account changed.');
  await ready; invalidateSessionRequests();
  complete(storedSession(2, 'b'));
  await assertion; expect(adapter).not.toHaveBeenCalled();
});

it('parses server-directed retry delays without accepting negative values', () => {
  expect(retryAfterDelay('60')).toBe(60000);
  expect(retryAfterDelay('-1')).toBeNull();
  expect(retryAfterDelay('Sat, 21 Nov 2026 15:01:00 GMT', Date.parse('2026-11-21T15:00:00Z'))).toBe(60000);
});
it('notifies the consent gate on a legal-acceptance denial without expiring the session', async () => {
  jest.mocked(getSessionValue).mockResolvedValue(JSON.stringify({
    accessToken: 'active-session',
    refreshToken: 'active-refresh',
    tokenType: 'Bearer',
    expiresInSeconds: 3600,
    identity: { id: 8, tenantId: 'tenant-8', email: 'driver@example.test', firstName: null, lastName: null,
      status: 'ACTIVE', roles: ['ROLE_DRIVER'], mustChangePassword: false,
      effectivePermissions: ['DRIVER_PORTAL_ASSIGNMENT_VIEW'] },
  }));
  const consentRequired = jest.fn();
  const unsubscribe = onLegalConsentRequired(consentRequired);
  apiClient.defaults.adapter = (async config => {
    throw new AxiosError('Legal acceptance required', 'ERR_BAD_REQUEST', config, undefined, {
      status: 403,
      statusText: 'Forbidden',
      headers: {},
      config,
      data: { error: { details: { authAction: 'ACCEPT_LEGAL_TERMS' } } },
    });
  }) as AxiosAdapter;

  try {
    await expect(apiClient.get('/portal/driver/rides')).rejects.toThrow();
    expect(consentRequired).toHaveBeenCalledTimes(1);
  } finally {
    unsubscribe();
  }
});

it('refreshes and retries once when permission revocation is reported', async () => {
  const sessionBody = {
    accessToken: 'active-session',
    refreshToken: 'active-refresh',
    tokenType: 'Bearer',
    expiresInSeconds: 3600,
    identity: {
      id: 8,
      tenantId: 'tenant-8',
      email: 'driver@example.test',
      firstName: null,
      lastName: null,
      status: 'ACTIVE',
      roles: ['ROLE_DRIVER'],
      mustChangePassword: false,
      effectivePermissions: ['DRIVER_PORTAL_ASSIGNMENT_VIEW'],
    },
  };
  jest.mocked(getSessionValue).mockResolvedValue(JSON.stringify(sessionBody));
  jest.spyOn(axios, 'post').mockResolvedValue({
    data: {
      success: true,
      data: {
        accessToken: 'refreshed-session',
        refreshToken: 'refreshed-refresh',
        tokenType: 'Bearer',
        expiresInSeconds: 3600,
        user: sessionBody.identity,
      },
    },
    status: 200,
    statusText: 'OK',
    headers: {},
    config: {} as never,
  });
  let callCount = 0;
  apiClient.defaults.adapter = (async config => {
    callCount += 1;
    if (callCount === 1) {
      throw new AxiosError('Permission revoked', 'ERR_BAD_REQUEST', config, undefined, {
        status: 403,
        statusText: 'Forbidden',
        headers: {},
        config,
        data: { error: { message: 'The required permission is not assigned to the current user.' } },
      });
    }
    return { config, data: { success: true, data: { items: [] } }, status: 200, statusText: 'OK', headers: {} };
  }) as AxiosAdapter;

  await expect(apiClient.get('/portal/driver/rides')).resolves.toMatchObject({ data: { success: true, data: { items: [] } } });
  expect(callCount).toBe(2);
});

it('rejects malformed envelopes without exposing server details and permits nullable snapshots', () => {
  for (const body of [null, {}, '<html>unavailable</html>', { success: 'true', data: [] }, { success: true }]) {
    expect(() => unwrapResponse(body as never)).toThrow(/response/);
  }
  expect(() => unwrapResponse({ success: false, data: null, error: { code: 'INTERNAL_ERROR', timestamp: '', message: 'SQLException secret' } })).toThrow('The request could not be completed. Refresh and try again.');
  expect(unwrapResponse({ success: true, data: null })).toBeNull();
});
