import { View } from 'react-native';
import { logClientEvent } from '../src/utils/clientTelemetry';
import { useQueryConnectivity } from '@hooks/useQueryConnectivity';
import { runtimeApi } from '@api/runtimeApi';
import { setServiceTimezone } from '../src/utils/serviceTime';
import { mobileRoleGroup } from "@auth/access";
import { LoadingState } from "@components/LoadingState";
import { OfflineSyncStatus } from '@components/OfflineSyncStatus';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getSessionValue, setSessionValue } from '../src/auth/sessionStorage';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import {
  useFonts,
  Inter_400Regular,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  Manrope_500Medium,
  Manrope_700Bold,
} from '@expo-google-fonts/manrope';
import * as SplashScreen from 'expo-splash-screen';
import { ThemeProvider } from '@theme/ThemeProvider';
import { useAppearancePreference } from '@theme/ThemeProvider';
import { AuthProvider, useAuth } from '@auth/AuthContext';
import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { pauseTripTracking, refreshTripTracking, resumeTripTracking, stopTripTracking } from '../src/tracking/activeTrip';
import { useOfflineQueue } from '@stores/offlineQueueStore';
import { usePushNotifications } from '@hooks/usePushNotifications';
import { useBrandingColors } from '@theme/BrandingContext';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

function SessionQueries({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  const owner = `${session?.identity.tenantId ?? ''}:${session?.identity.id ?? 'anonymous'}:${session?.identity.roles.slice().sort().join(',') ?? ''}:${session?.identity.effectivePermissions.slice().sort().join(',') ?? ''}`;
  const client = useMemo(() => new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  }), [owner]);
  useEffect(() => () => { void client.cancelQueries(); client.clear(); }, [client]);
  return <QueryClientProvider key={owner} client={client}>{children}</QueryClientProvider>;
}

function AuthGate() {
  const colors = useBrandingColors();
  const client = useQueryClient();
  const [settingsOwner, setSettingsOwner] = useState<string | null>(null);
  const {
    isAuthenticated,
    isLoading,
    getDefaultRoute,
    session,
    hasPermission,
    legalConsentStatus,
    legalConsentError,
  } = useAuth();
  const segments: readonly string[] = useSegments();
  const router = useRouter();
  const { drain } = useOfflineQueue();
  const trackingPausedForConsent = useRef(true);
  usePushNotifications({
    enabled: Boolean(isAuthenticated && legalConsentStatus && !legalConsentStatus.required && !legalConsentError),
  });

  useEffect(() => {
    let cancelled = false;
    setServiceTimezone(null); setSettingsOwner(null);
    const tenant = session?.identity.tenantId;
    const owner = `${tenant}:${session?.identity.id}`;
    if (!legalConsentStatus || legalConsentStatus.required || legalConsentError) return () => { cancelled = true; };
    let fresh = false;
    if (tenant) {
      const key = `service_timezone_${tenant}`;
      const cached = getSessionValue(key).then(zone => {
        if (!cancelled && !fresh && zone) {
          new Intl.DateTimeFormat('en-US', { timeZone: zone });
          setServiceTimezone(zone); setSettingsOwner(owner);
        }
      }).catch(() => { /* Online settings still establish the service timezone. */ });
      void runtimeApi.capabilities().then(result => {
        if (!cancelled) {
          fresh = true; setServiceTimezone(result.operationalSettings.timezone); setSettingsOwner(owner);
          void setSessionValue(key, result.operationalSettings.timezone).catch(() => { /* Offline cache is optional. */ });
        }
      }).catch(() => { void cached.finally(() => { if (!cancelled) setSettingsOwner(owner); }); /* Unknown-zone labels remain explicit. */ });
    }
    return () => { cancelled = true; setServiceTimezone(null); };
  }, [session?.identity.id, session?.identity.tenantId, legalConsentStatus?.required, legalConsentError]);

  useEffect(() => {
    if (isLoading) return;
    if (mobileRoleGroup(session) !== '(driver)' || session?.identity.mustChangePassword || session?.identity.mfaEnrollmentRequired) {
      trackingPausedForConsent.current = true;
      void stopTripTracking().catch(() => logClientEvent('warn', 'tracking.stop.failed'));
      return;
    }
    if (!hasPermission('DRIVER_PORTAL_RIDE_STATUS_UPDATE')) {
      trackingPausedForConsent.current = true;
      void stopTripTracking().catch(() => logClientEvent('warn', 'tracking.stop.failed'));
      useOfflineQueue.getState().clear();
      return;
    }
    if (!legalConsentStatus || legalConsentStatus.required || legalConsentError) {
      trackingPausedForConsent.current = true;
      void pauseTripTracking().catch(() => logClientEvent('warn', 'tracking.pause.failed'));
      return;
    }
    const resume = trackingPausedForConsent.current;
    trackingPausedForConsent.current = false;
    void (resume ? resumeTripTracking() : refreshTripTracking()).catch(() => logClientEvent('warn', 'tracking.refresh.failed'));
    const timer = setInterval(() => void refreshTripTracking().catch(() => logClientEvent('warn', 'tracking.refresh.failed')), 30000);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void refreshTripTracking().catch(() => logClientEvent('warn', 'tracking.refresh.failed')); });
    return () => { clearInterval(timer); listener.remove(); };
  }, [hasPermission, isLoading, session?.identity.id, session?.identity.roles, session?.identity.effectivePermissions, session?.identity.mustChangePassword, session?.identity.mfaEnrollmentRequired, legalConsentStatus, legalConsentError]);

  // Drain offline queue when connectivity restores
  useEffect(() => {
    if (legalConsentStatus?.required || legalConsentError) useOfflineQueue.getState().pause();
    if (mobileRoleGroup(session) !== '(driver)' || session?.identity.mustChangePassword
      || session?.identity.mfaEnrollmentRequired || !hasPermission('DRIVER_PORTAL_RIDE_STATUS_UPDATE') || !legalConsentStatus
      || legalConsentStatus.required || legalConsentError) return;
    async function sync() {
      if (!session?.identity.tenantId || mobileRoleGroup(session) !== '(driver)') return;
      const state = await NetInfo.fetch();
      if (state.isConnected && state.isInternetReachable !== false) {
        const result = await drain({ tenantId: session.identity.tenantId, userId: session.identity.id });
        if (result.success || result.conflicts) await client.invalidateQueries();
      }
    }
    const unsub = NetInfo.addEventListener(() => { void sync().catch(() => logClientEvent('warn', 'offline.sync.failed')); });
    const timer = setInterval(() => { void sync().catch(() => logClientEvent('warn', 'offline.sync.failed')); }, 15000);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void sync().catch(() => logClientEvent('warn', 'offline.sync.failed')); });
    void sync().catch(() => logClientEvent('warn', 'offline.sync.failed'));
    return () => { unsub(); clearInterval(timer); listener.remove(); };
  }, [drain, hasPermission, session?.identity.id, session?.identity.tenantId, session?.identity.roles, session?.identity.effectivePermissions, session?.identity.mustChangePassword, session?.identity.mfaEnrollmentRequired, legalConsentStatus, legalConsentError]);

  const inAuth = segments[0] === '(auth)';
  const passwordScreen = inAuth && segments[1] === 'change-password';
  const legalConsentScreen = inAuth && segments[1] === 'legal-consent';
  const mfaRequiredScreen = inAuth && segments[1] === 'mfa-required';
  const group = mobileRoleGroup(session);
  const defaultRoute = getDefaultRoute();
  const driverIdentity = group === '(driver)';
  const mfaRequired = Boolean(session?.identity.mfaEnrollmentRequired);
  const legalConsentPending = Boolean(
    isAuthenticated &&
      group &&
      !session?.identity.mustChangePassword &&
      !mfaRequired &&
      !legalConsentStatus &&
      !legalConsentError,
  );
  const legalConsentRequired = legalConsentError || Boolean(legalConsentStatus?.required);
  const authorized = isAuthenticated
    ? session?.identity.mustChangePassword ? passwordScreen
        : mfaRequired ? mfaRequiredScreen
          : !group || defaultRoute === '/unsupported' ? segments[0] === 'unsupported'
        : legalConsentPending ? false
          : legalConsentRequired ? legalConsentScreen
            : segments[0] === group
    : inAuth && !passwordScreen && !legalConsentScreen && !mfaRequiredScreen;
  useEffect(() => {
    if (!isLoading && !legalConsentPending && !authorized) router.replace(defaultRoute as never);
  }, [isLoading, legalConsentPending, authorized, session, segments, legalConsentStatus, legalConsentError]);
  const settingsPending = Boolean(
    session?.identity.tenantId &&
      legalConsentStatus &&
      !legalConsentStatus.required &&
    !legalConsentError &&
      settingsOwner !== `${session.identity.tenantId}:${session.identity.id}`,
  );
  if (isLoading || legalConsentPending || settingsPending || !authorized) return <LoadingState message="Preparing your account…" />;

  return (
    <>
    {driverIdentity && hasPermission('DRIVER_PORTAL_RIDE_STATUS_UPDATE') ? <OfflineSyncStatus /> : null}
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(driver)" />
      <Stack.Screen name="(rider)" />
      <Stack.Screen name="(guardian)" />
      <Stack.Screen name="unsupported" />
      <Stack.Screen name="+not-found" />
    </Stack>
    </>
  );
}

export default function RootLayout() {
  useQueryConnectivity();
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
    Manrope_500Medium,
    Manrope_700Bold,
  });

  if (!fontsLoaded && !fontError) return null;

  return (
    <ThemeProvider><ThemedAppRoot /></ThemeProvider>
  );
}

function ThemedAppRoot() {
  const colors = useBrandingColors();
  const { isLoading: appearanceLoading } = useAppearancePreference();
  useEffect(() => {
    if (!appearanceLoading) void SplashScreen.hideAsync().catch(() => undefined);
  }, [appearanceLoading]);
  if (appearanceLoading) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <AuthProvider>
          <SessionQueries><AppViewport><AuthGate /></AppViewport></SessionQueries>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AppViewport({ children }: { children: React.ReactNode }) {
  const colors = useBrandingColors();
  const { resolvedScheme } = useAppearancePreference();
  const segments = useSegments() as readonly string[];
  const roleScreen = ['(driver)', '(rider)', '(guardian)'].includes(segments[0]);
  return <SafeAreaView style={{ flex: 1, width: '100%', maxWidth: 1000, alignSelf: 'center', backgroundColor: roleScreen ? colors.secondaryDark : colors.surface }} edges={['top', 'left', 'right']}>
    <StatusBar style={roleScreen || resolvedScheme === 'dark' ? 'light' : 'dark'} />
    <View style={{ flex: 1, backgroundColor: colors.background }}>{children}</View>
    <SafeAreaView edges={['bottom']} style={{ backgroundColor: colors.surface }} />
  </SafeAreaView>;
}

export { ScreenErrorBoundary as ErrorBoundary } from '@components/ScreenErrorBoundary';
