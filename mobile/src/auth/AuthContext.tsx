import { mobileDefaultRoute, mobileRoleGroup } from "./access";
import { stopTripTracking } from '../tracking/activeTrip';
import React, {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useState,
  type PropsWithChildren,
} from 'react';
import { authApi, type LoginPayload } from '@api/authApi';
import { SESSION_KEY, onSessionExpired, onSessionRefreshed, invalidateSessionRequests } from '@api/client';
import type { AuthSession } from './types';
import { deleteSessionValue, getSessionValue, setSessionValue } from './sessionStorage';
import { unregisterCurrentPushToken } from '@hooks/usePushNotifications';
import { useOfflineQueue } from '@stores/offlineQueueStore';
import { legalApi, type LegalConsentStatus } from '@api/legalApi';

interface AuthContextValue {
  session: AuthSession | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  signIn: (payload: LoginPayload) => Promise<AuthSession>;
  signOut: () => Promise<void>;
  hasRole: (role: string) => boolean;
  getDefaultRoute: () => string;
  legalConsentStatus: LegalConsentStatus | null;
  legalConsentError: boolean;
  refreshLegalConsent: () => Promise<LegalConsentStatus | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function readStoredSession(): Promise<AuthSession | null> {
  try {
    const raw = await getSessionValue(SESSION_KEY);
    if (!raw) return null;
    const parsed=JSON.parse(raw) as AuthSession;
    if (typeof parsed.accessToken !== 'string' || !parsed.accessToken || typeof parsed.refreshToken !== 'string' || !parsed.refreshToken || !parsed.identity || (!Number.isSafeInteger(parsed.identity.id) || parsed.identity.id <= 0) || !Array.isArray(parsed.identity.roles) || !mobileRoleGroup(parsed)) {
      await deleteSessionValue(SESSION_KEY); return null;
    }
    return parsed;
  } catch {
    await deleteSessionValue(SESSION_KEY);
    return null;
  }
}

export function AuthProvider({ children }: PropsWithChildren) {
  const logoutInFlight = React.useRef<Promise<void> | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [legalConsentStatus, setLegalConsentStatus] = useState<LegalConsentStatus | null>(null);
  const [legalConsentError, setLegalConsentError] = useState(false);
  const legalConsentRequest = React.useRef(0);

  const loadLegalConsent = useCallback(async (nextSession: AuthSession | null) => {
    const requestId = ++legalConsentRequest.current;
    if (!nextSession || nextSession.identity.mustChangePassword || nextSession.identity.mfaEnrollmentRequired) {
      setLegalConsentStatus(null);
      setLegalConsentError(false);
      return null;
    }

    try {
      setLegalConsentStatus(null);
      setLegalConsentError(false);
      const status = await legalApi.consentStatus();
      if (requestId === legalConsentRequest.current) setLegalConsentStatus(status);
      return status;
    } catch {
      if (requestId === legalConsentRequest.current) {
        setLegalConsentStatus(null);
        setLegalConsentError(true);
      }
      return null;
    }
  }, []);

  const refreshLegalConsent = useCallback(
    () => loadLegalConsent(session),
    [loadLegalConsent, session],
  );

  useEffect(() => {
    readStoredSession().then(async stored => {
      setSession(stored);
      await loadLegalConsent(stored);
    }).catch(() => {
      setSession(null);
      void loadLegalConsent(null);
    }).finally(() => setIsLoading(false));

    const unsubscribeRefresh = onSessionRefreshed(next => {
      if (mobileRoleGroup(next) && Number.isSafeInteger(next.identity.id) && next.identity.id > 0) {
        setSession(next);
        void loadLegalConsent(next);
      } else {
        invalidateSessionRequests();
        void deleteSessionValue(SESSION_KEY).catch(() => { /* access is cleared in memory even if storage is unavailable */ });
        void stopTripTracking().catch(() => { /* expiry must still clear access */ });
        useOfflineQueue.getState().pause();
        setSession(null);
        void loadLegalConsent(null);
      }
    });
    const unsubscribe = onSessionExpired(() => {
      void stopTripTracking().catch(() => { /* expiry must still clear access */ });
      useOfflineQueue.getState().pause();
      setSession(null);
      void loadLegalConsent(null);
    });

    return () => {
      unsubscribe();
      unsubscribeRefresh();
    };
  }, [loadLegalConsent]);

  const value: AuthContextValue = {
    session,
    isAuthenticated: Boolean(session?.accessToken),
    isLoading,

    async signIn(payload: LoginPayload) {
      await logoutInFlight.current;
      invalidateSessionRequests();
      useOfflineQueue.getState().pause();
      await stopTripTracking();
      await deleteSessionValue(SESSION_KEY);
      setSession(null);
      const next = await authApi.signIn(payload);
      if (!mobileRoleGroup(next)) {
        try { await authApi.signOut(next.refreshToken); } catch { /* no unsupported credentials are retained */ }
        throw new Error('This account needs one driver, rider, or guardian profile. Contact your transport provider, or use the web portal for administration.');
      }
      useOfflineQueue.getState().retainOwner({ tenantId: next.identity.tenantId!, userId: next.identity.id });
      try {
        await setSessionValue(SESSION_KEY, JSON.stringify(next));
      } catch (error) {
        await deleteSessionValue(SESSION_KEY).catch(() => undefined);
        // Best-effort revoke the newly issued refresh session when local persistence fails.
        void authApi.signOut(next.refreshToken).catch(() => undefined);
        throw error;
      }
      setSession(next);
      await loadLegalConsent(next);
      return next;
    },

    async signOut() {
      if (logoutInFlight.current) return logoutInFlight.current;
      const currentRefreshToken = session?.refreshToken;
      invalidateSessionRequests();
      logoutInFlight.current = (async () => {
        try { await stopTripTracking(); } catch { /* local logout must still complete */ }
        try { await unregisterCurrentPushToken(); } catch { /* token is re-scoped on next registration */ }
        // Revoke device push access while authentication is still available, then
        // clear persisted credentials before changing the navigation tree.
        setSession(null);
        void loadLegalConsent(null);
        useOfflineQueue.getState().clear();
        await deleteSessionValue(SESSION_KEY);
        if (currentRefreshToken) {
          try { await authApi.signOut(currentRefreshToken); } catch { /* local logout is complete offline */ }
        }
      })().finally(() => { logoutInFlight.current = null; });
      return logoutInFlight.current;
    },

    hasRole(role: string) {
      return Boolean(session?.identity.roles.includes(role));
    },

    getDefaultRoute() {
      if (session && !session.identity.mustChangePassword && (legalConsentStatus?.required || legalConsentError)) {
        return '/(auth)/legal-consent';
      }
      return mobileDefaultRoute(session);
    },
    legalConsentStatus,
    legalConsentError,
    refreshLegalConsent,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
