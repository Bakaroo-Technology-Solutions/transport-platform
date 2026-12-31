import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from './ProtectedRoute';
import type { AuthSession } from '../types';

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));

vi.mock('../context/AuthContext', () => ({ useAuth }));
vi.mock('../../runtime/context/RuntimeCapabilitiesContext', () => ({
  useRuntimeCapabilities: () => ({ isLoading: false, moduleAccess: null }),
}));

function LocationProbe() {
  return <output data-testid="location">{useLocation().pathname}</output>;
}

function session(
  roles: string[],
  tenantId: string | null = 'tenant-123',
  effectivePermissions: string[] = [],
): AuthSession {
  return {
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    tokenType: 'Bearer',
    expiresInSeconds: 900,
    identity: {
      id: 1,
      email: 'user@example.com',
      firstName: 'Taylor',
      lastName: 'Morgan',
      tenantId,
      status: 'ACTIVE',
      mustChangePassword: false,
      roles,
      effectivePermissions,
    },
  };
}

function renderAt(pathname: string) {
  render(
    <MemoryRouter initialEntries={[pathname]}>
      <Routes>
        <Route
          path="/account/legal-consent"
          element={(
            <>
              <ProtectedRoute><div>Legal acceptance</div></ProtectedRoute>
              <LocationProbe />
            </>
          )}
        />
        <Route
          path="/platform/*"
          element={(
            <>
              <ProtectedRoute>
                <div>Protected workspace</div>
              </ProtectedRoute>
              <LocationProbe />
            </>
          )}
        />
        <Route
          path="/company/*"
          element={(
            <>
              <ProtectedRoute>
                <div>Protected workspace</div>
              </ProtectedRoute>
              <LocationProbe />
            </>
          )}
        />
        <Route
          path="/portal/driver/*"
          element={(
            <>
              <ProtectedRoute>
                <div>Protected workspace</div>
              </ProtectedRoute>
              <LocationProbe />
            </>
          )}
        />
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProtectedRoute role boundaries', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    useAuth.mockReset();
  });

  it('does not let a temporary-password account bypass password replacement by entering a workspace URL', () => {
    const temporary = session(['ROLE_TENANT_ADMIN']); temporary.identity.mustChangePassword = true;
    useAuth.mockReturnValue({ isAuthenticated: true, isLoading: false, hasRole: () => true, session: temporary, legalConsentStatus: null, legalConsentError: false });
    renderAt('/company/users');
    expect(screen.getByTestId('location').textContent).toBe('/account/password');
    expect(screen.queryByText('Protected workspace')).toBeNull();
  });

  it('requires privileged MFA enrollment before entering the workspace', () => {
    const restricted = session(['ROLE_TENANT_ADMIN']); restricted.identity.mfaEnrollmentRequired = true;
    useAuth.mockReturnValue({ isAuthenticated: true, isLoading: false, hasRole: () => true, session: restricted, legalConsentStatus: null, legalConsentError: false });
    renderAt('/company/users');
    expect(screen.getByTestId('location').textContent).toBe('/account/authenticator');
    expect(screen.queryByText('Protected workspace')).toBeNull();
  });

  it('requires acceptance of current legal documents before rendering the workspace', () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      hasRole: () => true,
      session: session(['ROLE_TENANT_ADMIN'], 'tenant-123', ['DASHBOARD_VIEW']),
      legalConsentStatus: { required: true },
      legalConsentError: false,
    });

    renderAt('/company/users');

    expect(screen.getByTestId('location').textContent).toBe('/account/legal-consent');
    expect(screen.queryByText('Protected workspace')).toBeNull();
  });

  it('keeps the legal acceptance route available when consent status cannot be checked', () => {
    const signOut = vi.fn();
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      hasRole: () => true,
      session: session(['ROLE_TENANT_ADMIN']),
      legalConsentStatus: null,
      legalConsentError: true,
      refreshLegalConsent: vi.fn(),
      signOut,
    });

    renderAt('/account/legal-consent');

    expect(screen.getByTestId('location').textContent).toBe('/account/legal-consent');
    expect(screen.queryByText('Legal acceptance')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('does not redirect from legal acceptance using stale consent after refresh fails', () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      hasRole: () => true,
      session: session(['ROLE_TENANT_ADMIN']),
      legalConsentStatus: { required: false },
      legalConsentError: true,
      refreshLegalConsent: vi.fn(),
      signOut: vi.fn(),
    });

    renderAt('/account/legal-consent');

    expect(screen.getByTestId('location').textContent).toBe('/account/legal-consent');
    expect(screen.getByText('Legal acceptance')).toBeTruthy();
  });

  it('returns a user with current acceptance to their default workspace', () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      hasRole: () => true,
      session: session(['ROLE_TENANT_ADMIN'], 'tenant-123', ['DASHBOARD_VIEW']),
      legalConsentStatus: { required: false },
      legalConsentError: false,
    });

    renderAt('/account/legal-consent');

    expect(screen.getByTestId('location').textContent).toBe('/company');
  });

  it('redirects a platform administrator away from the company workspace', () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      hasRole: () => true,
      session: session(['ROLE_PLATFORM_ADMIN'], null, ['PLATFORM_DASHBOARD_VIEW']),
      legalConsentStatus: { required: true },
      legalConsentError: true,
    });

    renderAt('/company/users');

    expect(screen.getByTestId('location').textContent).toBe('/platform');
  });

  it('redirects platform administrators away from the legal-consent screen', () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      hasRole: () => true,
      session: session(['ROLE_PLATFORM_ADMIN'], null, ['PLATFORM_DASHBOARD_VIEW']),
      legalConsentStatus: { required: true },
      legalConsentError: false,
    });

    renderAt('/account/legal-consent');

    expect(screen.getByTestId('location').textContent).toBe('/platform');
    expect(screen.queryByText('Legal acceptance')).toBeNull();
  });

  it('redirects a tenant administrator away from the platform workspace', () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      hasRole: () => true,
      session: session(['ROLE_TENANT_ADMIN'], 'tenant-123', ['DASHBOARD_VIEW']),
      legalConsentStatus: { required: false },
      legalConsentError: false,
    });

    renderAt('/platform/users');

    expect(screen.getByTestId('location').textContent).toBe('/company');
  });

  it('redirects a driver away from administrative workspaces', () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      hasRole: () => true,
      session: session(['ROLE_DRIVER']),
      legalConsentStatus: { required: false },
      legalConsentError: false,
    });

    renderAt('/company/drivers');

    expect(screen.getByTestId('location').textContent).toBe('/unauthorized');
  });

  it('blocks a driver from the legacy web driver portal', () => {
    useAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      hasRole: (role: string) => role === 'ROLE_DRIVER',
      session: session(['ROLE_DRIVER']),
      legalConsentStatus: { required: false },
      legalConsentError: false,
    });

    renderAt('/portal/driver/profile');

    expect(screen.getByTestId('location').textContent).toBe('/unauthorized');
    expect(screen.queryByText('Protected workspace')).toBeNull();
  });

  it.each(['ROLE_RIDER', 'ROLE_GUARDIAN'])('blocks %s even with a temporary password', role => {
    const mobile = session([role]); mobile.identity.mustChangePassword = true;
    useAuth.mockReturnValue({isAuthenticated:true,isLoading:false,hasRole:()=>true,session:mobile,legalConsentStatus:null,legalConsentError:false});
    renderAt('/company/users');
    expect(screen.getByTestId('location').textContent).toBe('/unauthorized');
    expect(screen.queryByText('Protected workspace')).toBeNull();
  });
});