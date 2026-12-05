import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useState,
  useRef,
  type PropsWithChildren,
} from "react";
import { authApi } from "../api/authApi";
import {
  getDefaultRoute as resolveDefaultRoute,
  hasRole as sessionHasRole,
  isPlatformAdmin,
  isMobileOnlyAccount,
} from "../access";
import type { AuthSession, LoginPayload } from "../types";
import {
  AUTH_SESSION_STORAGE_KEY,
  AUTH_SESSION_INVALIDATED_EVENT,
} from "../../../shared/config/storage";
import {
  setApiSession,
  SESSION_REFRESHED_EVENT,
  LEGAL_CONSENT_REQUIRED_EVENT,
} from "../../../shared/api/client";
import { legalApi, type LegalConsentStatus } from "../../legal/api/legalApi";

interface AuthContextValue {
  session: AuthSession | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  signIn: (payload: LoginPayload) => Promise<AuthSession>;
  signOut: () => void;
  hasRole: (role: string) => boolean;
  getDefaultRoute: () => string;
  legalConsentStatus: LegalConsentStatus | null;
  legalConsentError: boolean;
  refreshLegalConsent: () => Promise<LegalConsentStatus | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function persistSession(session: AuthSession | null) {
  try {
    if (session === null) {
      window.sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors to avoid breaking authentication flow.
  }
}

function readPersistedSession(): AuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (
      typeof parsed?.accessToken === "string" &&
      parsed.accessToken.length > 0 &&
      typeof parsed?.tokenType === "string" &&
      typeof parsed?.expiresInSeconds === "number" &&
      parsed.identity &&
      typeof parsed.identity.email === "string" &&
      Number.isSafeInteger(parsed.identity.id) && parsed.identity.id! > 0 &&
      Array.isArray(parsed.identity.roles) && parsed.identity.roles.every(role => typeof role === "string") &&
      (parsed.identity.tenantId === null || typeof parsed.identity.tenantId === "string")
    ) {
      const restored = parsed as AuthSession;
      return isMobileOnlyAccount(restored) ? null : restored;
    }
  } catch {
    // Ignore malformed storage and continue with server-side refresh.
  }
  return null;
}

function sameConsentContext(first: AuthSession | null, second: AuthSession | null) {
  return Boolean(
    first &&
      second &&
      first.identity.id === second.identity.id &&
      first.identity.tenantId === second.identity.tenantId &&
      first.identity.roles.length === second.identity.roles.length &&
      first.identity.roles.every((role) => second.identity.roles.includes(role)) &&
      first.identity.mustChangePassword === second.identity.mustChangePassword &&
      first.identity.mfaEnrollmentRequired === second.identity.mfaEnrollmentRequired,
  );
}

export function AuthProvider({ children }: PropsWithChildren) {
  const logoutInFlight = useRef<Promise<unknown> | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const sessionRef = useRef<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [legalConsentStatus, setLegalConsentStatus] = useState<LegalConsentStatus | null>(null);
  const [legalConsentError, setLegalConsentError] = useState(false);
  const legalConsentRequest = useRef(0);
  const legalConsentOwner = useRef<string | null>(null);

  const loadLegalConsent = useCallback(async (nextSession: AuthSession | null) => {
    const requestId = ++legalConsentRequest.current;
    if (!nextSession || isPlatformAdmin(nextSession) ||
      nextSession.identity.mustChangePassword || nextSession.identity.mfaEnrollmentRequired) {
      legalConsentOwner.current = null;
      setLegalConsentStatus(null);
      setLegalConsentError(false);
      return null;
    }

    const owner = `${nextSession.identity.tenantId ?? "platform"}:${nextSession.identity.id}`;
    const sameOwner = legalConsentOwner.current === owner;
    if (!sameOwner) setLegalConsentStatus(null);
    legalConsentOwner.current = owner;
    setLegalConsentError(false);
    try {
      const status = await legalApi.consentStatus();
      if (requestId === legalConsentRequest.current) setLegalConsentStatus(status);
      return status;
    } catch {
      if (requestId === legalConsentRequest.current) {
        if (!sameOwner) setLegalConsentStatus(null);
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
    const persistedSession = readPersistedSession();
    if (persistedSession) {
      setApiSession(persistedSession);
      sessionRef.current = persistedSession;
      setSession(persistedSession);
    }

    authApi.restoreSession().then(async (restored) => {
      if (isMobileOnlyAccount(restored)) {
        throw new Error("Use the Bakaroo Transport mobile app for rider, driver and guardian accounts.");
      }
      setApiSession(restored);
      sessionRef.current = restored;
      setSession(restored);
      persistSession(restored);
      await loadLegalConsent(restored);
    }).catch((error: unknown) => {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (!persistedSession || status === 401 || status === 403) {
        setApiSession(null);
        sessionRef.current = null;
        setSession(null);
        persistSession(null);
        void loadLegalConsent(null);
      } else {
        void loadLegalConsent(persistedSession);
      }
    }).finally(() => setIsLoading(false));

    const handleRefreshed = (event: Event) => {
      const refreshed = (event as CustomEvent<AuthSession>).detail;
      const allowed = isMobileOnlyAccount(refreshed) ? null : refreshed;
      const previous = sessionRef.current;
      setApiSession(allowed);
      sessionRef.current = allowed;
      setSession(allowed);
      persistSession(allowed);
      if (!sameConsentContext(previous, allowed)) void loadLegalConsent(allowed);
    };
    const handleLegalConsentRequired = () => {
      const activeSession = sessionRef.current;
      if (activeSession) void loadLegalConsent(activeSession);
    };
    window.addEventListener(SESSION_REFRESHED_EVENT, handleRefreshed);
    window.addEventListener(LEGAL_CONSENT_REQUIRED_EVENT, handleLegalConsentRequired);
    const handleSessionInvalidated = () => {
      setApiSession(null);
      sessionRef.current = null;
      setSession(null);
      persistSession(null);
      void loadLegalConsent(null);
    };

    window.addEventListener(
      AUTH_SESSION_INVALIDATED_EVENT,
      handleSessionInvalidated,
    );

    return () => {
      window.removeEventListener(SESSION_REFRESHED_EVENT, handleRefreshed);
      window.removeEventListener(LEGAL_CONSENT_REQUIRED_EVENT, handleLegalConsentRequired);
      window.removeEventListener(
        AUTH_SESSION_INVALIDATED_EVENT,
        handleSessionInvalidated,
      );
    };
  }, [loadLegalConsent]);

  const value: AuthContextValue = {
    session,
    isAuthenticated: Boolean(session?.accessToken),
    isLoading,
    async signIn(payload: LoginPayload) {
      await logoutInFlight.current;
      setApiSession(null);
      sessionRef.current = null;
      setSession(null);
      persistSession(null);
      await loadLegalConsent(null);
      const nextSession = await authApi.signIn(payload);
      if (isMobileOnlyAccount(nextSession)) {
        throw new Error("Use the Bakaroo Transport mobile app for rider, driver and guardian accounts.");
      }
      setApiSession(nextSession);
      sessionRef.current = nextSession;
      setSession(nextSession);
      persistSession(nextSession);
      await loadLegalConsent(nextSession);
      return nextSession;
    },
    signOut() {
      logoutInFlight.current = authApi.signOut().catch(() => undefined).finally(() => { logoutInFlight.current = null; });
      setApiSession(null);
      sessionRef.current = null;
      setSession(null);
      persistSession(null);
      void loadLegalConsent(null);
    },
    hasRole(role: string) {
      return sessionHasRole(session, role);
    },
    getDefaultRoute() {
      return resolveDefaultRoute(session);
    },
    legalConsentStatus,
    legalConsentError,
    refreshLegalConsent,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider.");
  }

  return context;
}
