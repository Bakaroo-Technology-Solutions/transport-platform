import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Alert, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@auth/AuthContext';
import { mobileRoleGroup } from '@auth/access';
import Constants from 'expo-constants';
import { pushNotificationsApi } from '@api/pushNotificationsApi';
import { getSessionValue, setSessionValue, deleteSessionValue } from '@auth/sessionStorage';
import { logClientEvent } from '@utils/clientTelemetry';

const PUSH_TOKEN_KEY = 'device_push_token';
let foregroundOwner: { tenantId: string | null | undefined; id: number } | null = null;
export function mayPresentNotification(data: Record<string, unknown> | undefined, owner: typeof foregroundOwner) {
  return !!owner && !!data && typeof data.tenantId === 'string' && data.tenantId === owner.tenantId
    && Number.isSafeInteger(Number(data.recipientUserId)) && Number(data.recipientUserId) === owner.id;
}

Notifications.setNotificationHandler({
  handleNotification: async notification => {
    const allowed = mayPresentNotification(notification.request.content.data, foregroundOwner);
    return { shouldShowAlert: allowed, shouldPlaySound: allowed, shouldSetBadge: allowed, shouldShowBanner: allowed, shouldShowList: allowed };
  },
});

function resolveProjectId(): string | undefined {
  const easProjectId = Constants.easConfig?.projectId;
  if (easProjectId && easProjectId.trim().length > 0) {
    return easProjectId.trim();
  }

  const expoProjectId =
    (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  if (expoProjectId && expoProjectId.trim().length > 0) {
    return expoProjectId.trim();
  }

  return undefined;
}

export type PushRegistrationStage = 'channel' | 'permission' | 'project' | 'expo-token' | 'backend' | 'storage';
export class PushRegistrationError extends Error {
  constructor(public readonly stage: PushRegistrationStage, public readonly reason: string, public readonly retryable: boolean) {
    super(`Push registration failed at ${stage}: ${reason}`);
  }
}

async function registrationStep<T>(stage: PushRegistrationStage, operation: () => Promise<T>): Promise<T> {
  try { return await operation(); }
  catch (error) {
    // Only fixed classifications leave the device; never log tokens or raw SDK errors.
    const candidate = error as { message?: string; response?: { status?: number } } | null;
    const message = typeof candidate?.message === 'string' ? candidate.message.toLowerCase() : '';
    const status = candidate?.response?.status;
    const configuration = /firebase|google-services|sender.?id|invalid project|project.?id/.test(message);
    const reason = configuration ? 'configuration' : status === 401 || status === 403 ? 'access-denied'
      : status === 429 ? 'rate-limited' : status && status >= 400 && status < 500 ? 'request-rejected' : 'unavailable';
    throw new PushRegistrationError(stage, reason, !configuration && reason !== 'access-denied' && reason !== 'request-rejected');
  }
}

export async function registerForPushNotifications(): Promise<string | null> {
  if (!Device.isDevice) return null;

  // Android 13 needs a channel before the notification permission prompt.
  if (Platform.OS === 'android') {
    await registrationStep('channel', () => Notifications.setNotificationChannelAsync('default', {
      name: 'Default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    }));
  }
  const permission = await registrationStep('permission', async () => {
    const existing = await Notifications.getPermissionsAsync();
    return existing.status === 'granted' ? existing : Notifications.requestPermissionsAsync();
  });
  if (permission.status !== 'granted') return null;

  const projectId = resolveProjectId();
  if (!projectId) throw new PushRegistrationError('project', 'missing-configuration', false);
  const token = await registrationStep('expo-token', () => Notifications.getExpoPushTokenAsync({ projectId }));
  return token.data;
}

/** Accept only known destinations; screen APIs still enforce current resource access. */
export function notificationDestination(data: Record<string, unknown>, group: string, now = Date.now()): string | null {
  if (!['(driver)', '(rider)', '(guardian)'].includes(group)) return null;
  if (data.expiresAt != null && (typeof data.expiresAt !== 'string'
    || !Number.isFinite(Date.parse(data.expiresAt)) || Date.parse(data.expiresAt) <= now)) return null;
  const prefix = `/${group}/`;
  const link = data.deepLink;
  if (typeof link === 'string') {
    // Reject encoded separators, query parameters, fragments and traversal outright.
    const staticRoutes = group === '(driver)'
      ? ['notifications', 'compliance', 'vehicle', 'routes', 'rides', 'payments', 'profile']
      : ['notifications', 'rides', 'billing', 'profile', ...(group === '(guardian)' ? ['riders'] : [])];
    if (staticRoutes.some(route => link === prefix + route)) return link;
    const match = link.match(/^\/\((driver|rider|guardian)\)\/(rides|routes)\/([1-9]\d*)$/);
    if (match && `(${match[1]})` === group && (match[2] === 'rides' || group === '(driver)')
      && Number.isSafeInteger(Number(match[3]))) return link;
    return null;
  }
  const rideId = typeof data.rideId === 'number' || typeof data.rideId === 'string' ? Number(data.rideId) : NaN;
  return Number.isSafeInteger(rideId) && rideId > 0 ? `${prefix}rides/${rideId}` : null;
}

export function usePushNotifications({ enabled = true }: { enabled?: boolean } = {}) {
  const client = useQueryClient();
  const router = useRouter();
  const handled = useRef(new Set<string>());
  const { session, hasPermission } = useAuth();
  const notificationListener = useRef<Notifications.EventSubscription | null>(null);
  const responseListener = useRef<Notifications.EventSubscription | null>(null);

  useEffect(() => {
    let active = true;
    const group = mobileRoleGroup(session);
    const portalUser = enabled && !!group && hasPermission('NOTIFICATION_DEVICE_REGISTER')
      && !session?.identity.mustChangePassword && !session?.identity.mfaEnrollmentRequired;
    if (!portalUser) { foregroundOwner = null; return; }
    const owner = session!.identity;
    foregroundOwner = owner;

    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    if (portalUser) {
      const register = async (attempt: number) => {
        try {
          const token = await registerForPushNotifications();
          if (!active) return;
          if (!token) {
            logClientEvent('info', 'push.registration.skipped', { reason: 'no-token-or-permission' });
            return;
          }
          const platform = Platform.OS === 'ios' || Platform.OS === 'android' || Platform.OS === 'web' ? Platform.OS : 'web';
          await registrationStep('backend', () => pushNotificationsApi.register({ token, platform }));
          if (active) await registrationStep('storage', () => setSessionValue(PUSH_TOKEN_KEY, token));
        } catch (cause) {
          if (!active) return;
          const error = cause instanceof PushRegistrationError ? cause : new PushRegistrationError('expo-token', 'unknown', false);
          logClientEvent('warn', `push.registration.failed.${error.stage}.${error.reason}`);
          // Retry transient failures twice, without blocking navigation or retrying permission denial.
          if (error.retryable && attempt < 2) {
            retryTimer = setTimeout(() => { if (active) void register(attempt + 1); }, attempt === 0 ? 15000 : 60000);
          }
        }
      };
      void register(0);
    }

    notificationListener.current = Notifications.addNotificationReceivedListener(notification => {
      if (mayPresentNotification(notification.request.content.data, owner)) void client.invalidateQueries();
    });

    const handleResponse = (response: Notifications.NotificationResponse) => {
      if (!active || !session) return;
      const data = response.notification.request.content.data as Record<string, unknown>;
      if (data?.tenantId !== session.identity.tenantId || Number(data?.recipientUserId) !== session.identity.id) return;
      const notificationId = typeof data.notificationId === 'number' && Number.isSafeInteger(data.notificationId) && data.notificationId > 0
        ? String(data.notificationId) : response.notification.request.identifier;
      const key = `${session.identity.tenantId}:${session.identity.id}:${notificationId}`;
      if (handled.current.has(key)) return;
      const destination = notificationDestination(data, group!);
      handled.current.add(key);
      if (handled.current.size > 100) handled.current.delete(handled.current.values().next().value!);
      if (destination) router.navigate(destination as never);
      else Alert.alert('Alert unavailable', 'Open Alerts to check the latest updates.', [
        { text: 'Close', style: 'cancel' },
        { text: 'Open Alerts', onPress: () => router.navigate(`/${group}/notifications` as never) },
      ]);
      void Notifications.clearLastNotificationResponseAsync().catch(() => logClientEvent('warn', 'push.response.clear.failed'));
    };
    responseListener.current = Notifications.addNotificationResponseReceivedListener(handleResponse);
    void Notifications.getLastNotificationResponseAsync().then(response => { if (response) handleResponse(response); }).catch(() => { if (active) logClientEvent('warn', 'push.response.load.failed'); });

    return () => {
      active = false;
      if (foregroundOwner === owner) foregroundOwner = null;
      if (retryTimer) clearTimeout(retryTimer);
      notificationListener.current?.remove();
      responseListener.current?.remove();
    };
  }, [enabled, hasPermission, router, session]);
}

export async function unregisterCurrentPushToken() {
  await Notifications.clearLastNotificationResponseAsync();
  const token = await getSessionValue(PUSH_TOKEN_KEY);
  if (!token) {
    return;
  }
  try {
    await pushNotificationsApi.unregister(token);
  } finally {
    await deleteSessionValue(PUSH_TOKEN_KEY);
  }
}
