import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./AuthContext";
import { authApi } from "../api/authApi";
import { AUTH_SESSION_STORAGE_KEY } from "../../../shared/config/storage";
import type { AuthSession } from "../types";
import { legalApi } from "../../legal/api/legalApi";
import { LEGAL_CONSENT_REQUIRED_EVENT, SESSION_REFRESHED_EVENT, setApiSession } from "../../../shared/api/client";

vi.mock("../api/authApi", () => ({
  authApi: { restoreSession: vi.fn(), signIn: vi.fn(), signOut: vi.fn() },
}));
vi.mock("../../legal/api/legalApi", () => ({
  legalApi: { consentStatus: vi.fn() },
}));

function Probe() {
  const { isLoading, isAuthenticated } = useAuth();
  const { legalConsentStatus } = useAuth();
  return <>
    <output>{isLoading ? "loading" : isAuthenticated ? "signed in" : "signed out"}</output>
    <output>{legalConsentStatus?.required ? "consent required" : legalConsentStatus ? "consent accepted" : "consent unavailable"}</output>
  </>;
}

function mobileSession(role: string): AuthSession {
  return {
    accessToken: "legacy-mobile-role-web-token", tokenType: "Bearer", expiresInSeconds: 900,
    identity: {
      id: 1, email: "sample@example.test", firstName: "Test", lastName: "Sample",
      tenantId: "tenant-a", status: "ACTIVE", mustChangePassword: false,
      roles: [role], effectivePermissions: [],
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(legalApi.consentStatus).mockResolvedValue({
    privacyVersion: "policy-1",
    termsVersion: "terms-1",
    privacyAccepted: true,
    termsAccepted: true,
    required: false,
  });
  window.sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  setApiSession(null);
});

it.each(["ROLE_DRIVER", "ROLE_RIDER", "ROLE_GUARDIAN"])(
  "does not retain a persisted %s web session after rejected refresh",
  async role => {
    window.sessionStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(mobileSession(role)));
    vi.mocked(authApi.restoreSession).mockRejectedValue(new Error("Use the mobile app."));
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByText("signed out")).toBeTruthy());
    expect(window.sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull();
  },
);

it("rejects a mobile-role response from web session restoration", async () => {
  vi.mocked(authApi.restoreSession).mockResolvedValue(mobileSession("ROLE_RIDER"));
  render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(screen.getByText("signed out")).toBeTruthy());
  expect(window.sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull();
});

it("does not load or require legal consent for platform administrators", async () => {
  const platformAdmin = mobileSession("ROLE_PLATFORM_ADMIN");
  platformAdmin.identity.tenantId = null;
  vi.mocked(authApi.restoreSession).mockResolvedValue(platformAdmin);

  render(<AuthProvider><Probe /></AuthProvider>);

  await waitFor(() => expect(screen.getByText("signed in")).toBeTruthy());
  expect(screen.getByText("consent unavailable")).toBeTruthy();
  expect(legalApi.consentStatus).not.toHaveBeenCalled();
});

it.each([401,403])('clears a persisted admin session when refresh authoritatively rejects it (%s)',async status=>{
  const cached=mobileSession('ROLE_PLATFORM_ADMIN');cached.identity.tenantId=null;
  window.sessionStorage.setItem(AUTH_SESSION_STORAGE_KEY,JSON.stringify(cached));
  vi.mocked(authApi.restoreSession).mockRejectedValue({response:{status}});
  render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(()=>expect(screen.getByText('signed out')).toBeTruthy());
  expect(window.sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull();
});

it('restores the server MFA requirement instead of retaining a legacy admin identity',async()=>{
  const legacy=mobileSession('ROLE_PLATFORM_ADMIN');legacy.identity.tenantId=null;
  window.sessionStorage.setItem(AUTH_SESSION_STORAGE_KEY,JSON.stringify(legacy));
  vi.mocked(authApi.restoreSession).mockResolvedValue({...legacy,identity:{...legacy.identity,mfaEnrollmentRequired:true}});
  function RouteProbe(){return <output>{useAuth().getDefaultRoute()}</output>;}
  render(<AuthProvider><RouteProbe /></AuthProvider>);
  await screen.findByText('/account/authenticator');
});

it("preserves consent status during a same-account token refresh", async () => {
  const admin = mobileSession("ROLE_TENANT_ADMIN");
  vi.mocked(authApi.restoreSession).mockResolvedValue(admin);
  render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText("consent accepted");
  expect(legalApi.consentStatus).toHaveBeenCalledTimes(1);

  window.dispatchEvent(new CustomEvent(SESSION_REFRESHED_EVENT, {
    detail: { ...admin, accessToken: "refreshed-token" },
  }));

  expect(screen.getByText("consent accepted")).toBeTruthy();
  expect(legalApi.consentStatus).toHaveBeenCalledTimes(1);
});

it("refreshes consent after a protected API reports that legal acceptance is required", async () => {
  const admin = mobileSession("ROLE_TENANT_ADMIN");
  vi.mocked(authApi.restoreSession).mockResolvedValue(admin);
  vi.mocked(legalApi.consentStatus)
    .mockResolvedValueOnce({ privacyVersion: "policy-1", termsVersion: "terms-1", privacyAccepted: true, termsAccepted: true, required: false })
    .mockResolvedValueOnce({ privacyVersion: "policy-2", termsVersion: "terms-2", privacyAccepted: false, termsAccepted: false, required: true });
  render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText("consent accepted");

  window.dispatchEvent(new Event(LEGAL_CONSENT_REQUIRED_EVENT));

  await screen.findByText("consent required");
  expect(screen.getByText("signed in")).toBeTruthy();
  expect(legalApi.consentStatus).toHaveBeenCalledTimes(2);
});
