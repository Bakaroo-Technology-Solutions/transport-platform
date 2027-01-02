import { setSessionValue } from './sessionStorage';
import React from 'react';
import { Text } from 'react-native';
import type { AuthSession } from './types';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AuthProvider, useAuth } from './AuthContext';
import { legalApi } from '@api/legalApi';
import { stopTripTracking } from '../tracking/activeTrip';
const mockSession = { accessToken: 'token', refreshToken: 'refresh', tokenType: 'Bearer', expiresInSeconds: 3600, identity: { id: 1, tenantId: 'tenant', email: 'driver@example.test', firstName: 'Taylor', lastName: 'Reed', status: 'ACTIVE', roles: ['ROLE_DRIVER'], effectivePermissions: ['DRIVER_PORTAL_ASSIGNMENT_VIEW', 'NOTIFICATION_VIEW'], mustChangePassword: false } };
let mockStored: string | null;
let mockRefresh: ((session: AuthSession) => void) | undefined;
let mockConsentRequired: (() => void) | undefined;
const mockDelete = jest.fn(async () => { mockStored = null; });
const mockClearQueue = jest.fn();
const mockSignIn = jest.fn();
const mockLogout = jest.fn((token?: string) => new Promise<void>(() => { void token; }));
jest.mock('./sessionStorage', () => ({ getSessionValue: () => Promise.resolve(mockStored), deleteSessionValue: () => mockDelete(), setSessionValue: jest.fn() }));
jest.mock('@api/client', () => ({ SESSION_KEY: 'auth_session', onSessionExpired: () => () => {}, onLegalConsentRequired: (callback: () => void) => { mockConsentRequired = callback; return () => { mockConsentRequired = undefined; }; }, onSessionRefreshed: (callback: (session: AuthSession) => void) => { mockRefresh = callback; return () => { mockRefresh = undefined; }; }, invalidateSessionRequests: jest.fn() }));
jest.mock('@api/authApi', () => ({ authApi: { signOut: (token: string) => mockLogout(token), signIn: (...args: unknown[]) => mockSignIn(...args) } }));
jest.mock('@api/legalApi', () => ({
  legalApi: {
    consentStatus: jest.fn().mockResolvedValue({
      privacyVersion: 'policy-1',
      termsVersion: 'terms-1',
      privacyAccepted: true,
      termsAccepted: true,
      required: false,
    }),
  },
}));
jest.mock('../tracking/activeTrip', () => ({ stopTripTracking: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@hooks/usePushNotifications', () => ({ unregisterCurrentPushToken: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@stores/offlineQueueStore', () => ({ useOfflineQueue: { getState: () => ({ clear: mockClearQueue, pause: jest.fn(), retainOwner: jest.fn() }) } }));
function Probe() {
  const auth = useAuth();
  return <><Text>{auth.isLoading ? 'Loading' : auth.isAuthenticated ? 'Signed in' : 'Signed out'}</Text>
    <Text>{auth.legalConsentStatus?.required ? 'Consent required' : auth.legalConsentStatus ? 'Consent accepted' : 'Consent unavailable'}</Text>
    <Text accessibilityRole="button" onPress={() => auth.signOut()}>Log out</Text></>;
}
beforeEach(() => {
  jest.clearAllMocks();
  mockStored = null;
  mockRefresh = undefined;
  mockConsentRequired = undefined;
  mockClearQueue.mockClear();
});
it('removes persisted credentials before reporting signed out, even while server logout is pending', async () => {
  mockStored = JSON.stringify(mockSession);
  let finishDelete: (() => void) | undefined;
  mockDelete.mockImplementationOnce(() => new Promise<void>(resolve => {
    finishDelete = () => { mockStored = null; resolve(); };
  }));
  const view = render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(screen.getByText('Signed in')).toBeTruthy());
  fireEvent.press(screen.getByText('Log out'));
  await waitFor(() => expect(mockDelete).toHaveBeenCalledTimes(1));
  expect(screen.getByText('Signed in')).toBeTruthy();
  expect(mockStored).not.toBeNull();
  await act(async () => { finishDelete?.(); });
  await waitFor(() => expect(screen.getByText('Signed out')).toBeTruthy());
  expect(mockStored).toBeNull(); expect(mockDelete).toHaveBeenCalledTimes(1);
  view.unmount();
  render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(screen.getByText('Signed out')).toBeTruthy());
  expect(screen.queryByText('Signed in')).toBeNull();
});

it('keeps the in-memory session if secure credential deletion fails', async () => {
  mockStored = JSON.stringify(mockSession);
  mockDelete.mockRejectedValueOnce(new Error('Secure storage unavailable.'));
  function SignOutProbe() {
    const auth = useAuth();
    const [error, setError] = React.useState('');
    return <><Text>{auth.isAuthenticated ? 'Signed in' : 'Signed out'}</Text><Text>{error}</Text>
      <Text onPress={() => { void auth.signOut().catch(caught => setError(caught.message)); }}>Log out</Text></>;
  }
  render(<AuthProvider><SignOutProbe /></AuthProvider>);
  await screen.findByText('Signed in');

  fireEvent.press(screen.getByText('Log out'));

  await screen.findByText('Secure storage unavailable.');
  expect(screen.getByText('Signed in')).toBeTruthy();
  expect(mockStored).not.toBeNull();
  expect(mockClearQueue).not.toHaveBeenCalled();
});

it('clears access if a refreshed identity gains ambiguous mobile roles', async () => {
  mockStored = JSON.stringify(mockSession);
  render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(screen.getByText('Signed in')).toBeTruthy());
  act(() => mockRefresh?.({ ...mockSession, identity: { ...mockSession.identity, roles: ['ROLE_DRIVER', 'ROLE_GUARDIAN'] } }));
  await waitFor(() => expect(screen.getByText('Signed out')).toBeTruthy());
  expect(mockStored).toBeNull();
});

it('keeps mobile access when staff roles are added to the same mobile identity', async () => {
  mockStored = JSON.stringify(mockSession);
  render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(screen.getByText('Signed in')).toBeTruthy());
  act(() => mockRefresh?.({
    ...mockSession,
    identity: {
      ...mockSession.identity,
      roles: ['ROLE_DRIVER', 'ROLE_TENANT_ADMIN'],
    },
  }));
  await waitFor(() => expect(screen.getByText('Signed in')).toBeTruthy());
  expect(screen.queryByText('Signed out')).toBeNull();
});

it('revokes the newly issued rider session if secure storage cannot save it', async () => {
  mockStored = null;
  mockSignIn.mockResolvedValueOnce({ ...mockSession, identity: { ...mockSession.identity, roles: ['ROLE_RIDER'] } });
  jest.mocked(setSessionValue).mockRejectedValueOnce(new Error('Secure storage unavailable.'));
  function SignInProbe() {
    const auth = useAuth();
    const [message, setMessage] = React.useState('');
    return <><Text>{auth.isAuthenticated ? 'Signed in' : 'Signed out'}</Text><Text>{message}</Text>
      <Text onPress={() => { void auth.signIn({ email: 'rider@example.test', password: 'test-password' }).catch(error => setMessage(error.message)); }}>Sign in rider</Text></>;
  }
  render(<AuthProvider><SignInProbe /></AuthProvider>);
  await act(async () => {});
  fireEvent.press(screen.getByText('Sign in rider'));
  await screen.findByText('Secure storage unavailable.');
  expect(mockLogout).toHaveBeenCalledWith('refresh');
  expect(screen.queryByText('Signed in')).toBeNull();
  expect(mockStored).toBeNull();
});

it('routes a newly signed-in user to legal acceptance before the home screen', async () => {
  mockStored = null;
  mockSignIn.mockResolvedValueOnce(mockSession);
  jest.mocked(legalApi.consentStatus).mockResolvedValueOnce({
    privacyVersion: 'policy-2',
    termsVersion: 'terms-2',
    privacyAccepted: false,
    termsAccepted: false,
    required: true,
  });
  function RouteProbe() {
    const auth = useAuth();
    return <><Text>{auth.getDefaultRoute()}</Text><Text onPress={() => { void auth.signIn({ email: mockSession.identity.email, password: 'test-password' }); }}>Sign in</Text></>;
  }
  render(<AuthProvider><RouteProbe /></AuthProvider>);
  await act(async () => {});

  fireEvent.press(screen.getByText('Sign in'));

  await screen.findByText('/(auth)/legal-consent');
});

it('refreshes consent after an API denial without signing out', async () => {
  mockStored = JSON.stringify(mockSession);
  jest.mocked(legalApi.consentStatus)
    .mockResolvedValueOnce({ privacyVersion: 'policy-1', termsVersion: 'terms-1', privacyAccepted: true, termsAccepted: true, required: false })
    .mockResolvedValueOnce({ privacyVersion: 'policy-2', termsVersion: 'terms-2', privacyAccepted: false, termsAccepted: false, required: true });
  render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText('Consent accepted');

  await act(async () => { mockConsentRequired?.(); });

  await screen.findByText('Consent required');
  expect(screen.getByText('Signed in')).toBeTruthy();
  expect(mockDelete).not.toHaveBeenCalled();
});

it('preserves consent and tracking during a same-account token refresh', async () => {
  mockStored = JSON.stringify(mockSession);
  render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText('Consent accepted');
  expect(legalApi.consentStatus).toHaveBeenCalledTimes(1);

  act(() => mockRefresh?.({ ...mockSession, accessToken: 'refreshed-token' }));

  expect(screen.getByText('Consent accepted')).toBeTruthy();
  expect(legalApi.consentStatus).toHaveBeenCalledTimes(1);
  expect(stopTripTracking).not.toHaveBeenCalled();
});

it('routes MFA-required mobile sessions to the enrollment information screen', async () => {
  const mfaSession = {
    ...mockSession,
    identity: {
      ...mockSession.identity,
      roles: ['ROLE_DRIVER', 'ROLE_PLATFORM_ADMIN'],
      mfaEnrollmentRequired: true,
    },
  };
  mockStored = JSON.stringify(mfaSession);
  function RouteProbe() {
    return <Text>{useAuth().getDefaultRoute()}</Text>;
  }

  render(<AuthProvider><RouteProbe /></AuthProvider>);

  await screen.findByText('/(auth)/mfa-required');
  expect(legalApi.consentStatus).not.toHaveBeenCalled();
});
