import type { AuthSession } from './types';

export type MobileRoleGroup = '(driver)' | '(guardian)' | '(rider)';

const MOBILE_ROLE_GROUPS: Record<string, MobileRoleGroup> = {
  ROLE_DRIVER: '(driver)',
  ROLE_GUARDIAN: '(guardian)',
  ROLE_RIDER: '(rider)',
};

function normalizedRoles(session: AuthSession | null): string[] {
  if (
    !session?.identity?.tenantId
    || typeof session.identity.tenantId !== 'string'
    || !Array.isArray(session.identity.roles)
    || !session.identity.roles.every((role) => typeof role === 'string')
  ) {
    return [];
  }
  return session.identity.roles.map((role) => role.trim().toUpperCase());
}

export function mobileRoleOptions(session: AuthSession | null): MobileRoleGroup[] {
  const identityGroups = [...new Set(
    normalizedRoles(session)
      .map((role) => MOBILE_ROLE_GROUPS[role])
      .filter((group): group is MobileRoleGroup => Boolean(group)),
  )];
  return identityGroups.length === 1 ? identityGroups : [];
}

export function mobileRoleGroup(session: AuthSession | null): MobileRoleGroup | null {
  const options = mobileRoleOptions(session);
  if (options.length !== 1) return null;
  return options[0];
}

export function isValidAuthSession(value: unknown): value is AuthSession {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const session = value as Record<string, unknown>;
  const identity = session.identity;
  if (!identity || typeof identity !== 'object' || Array.isArray(identity)) return false;
  const user = identity as Record<string, unknown>;
  return typeof session.accessToken === 'string' && session.accessToken.length > 0
    && typeof session.refreshToken === 'string' && session.refreshToken.length > 0
    && typeof session.tokenType === 'string' && session.tokenType.length > 0
    && typeof session.expiresInSeconds === 'number' && Number.isFinite(session.expiresInSeconds) && session.expiresInSeconds > 0
    && Number.isSafeInteger(user.id) && Number(user.id) > 0
    && typeof user.email === 'string'
    && (user.firstName === null || typeof user.firstName === 'string')
    && (user.lastName === null || typeof user.lastName === 'string')
    && (user.tenantId === null || typeof user.tenantId === 'string')
    && typeof user.status === 'string'
    && typeof user.mustChangePassword === 'boolean'
    && (user.mfaEnrollmentRequired === undefined || typeof user.mfaEnrollmentRequired === 'boolean')
    && (user.subscriptionRecovery === undefined || typeof user.subscriptionRecovery === 'boolean')
    && Array.isArray(user.roles) && user.roles.every(role => typeof role === 'string')
    && Array.isArray(user.effectivePermissions) && user.effectivePermissions.every(permission => typeof permission === 'string');
}

export function hasPermission(session: AuthSession | null, permission: string): boolean {
  return session !== null
    && mobileRoleGroup(session) !== null
    && !session.identity.mustChangePassword
    && !session.identity.mfaEnrollmentRequired
    && Array.isArray(session.identity.effectivePermissions)
    && session.identity.effectivePermissions.includes(permission);
}

export function hasAnyPermission(session: AuthSession | null, permissions: readonly string[]): boolean {
  return permissions.some(permission => hasPermission(session, permission));
}

export function hasAllPermissions(session: AuthSession | null, permissions: readonly string[]): boolean {
  return permissions.length > 0 && permissions.every(permission => hasPermission(session, permission));
}

const PAGE_PERMISSIONS: Record<MobileRoleGroup, Record<string, readonly string[]>> = {
  '(driver)': {
    index: ['DRIVER_PORTAL_ASSIGNMENT_VIEW'],
    rides: ['DRIVER_PORTAL_ASSIGNMENT_VIEW'],
    routes: ['DRIVER_PORTAL_ASSIGNMENT_VIEW'],
    payments: ['DRIVER_EARNINGS_VIEW_OWN', 'DRIVER_PAYOUT_VIEW_OWN'],
    compliance: ['DRIVER_PORTAL_COMPLIANCE_VIEW'],
    vehicle: ['DRIVER_PORTAL_VEHICLE_VIEW'],
    profile: ['DRIVER_PORTAL_ASSIGNMENT_VIEW'],
    notifications: ['NOTIFICATION_VIEW'],
  },
  '(rider)': {
    index: ['RIDER_PORTAL_TRIP_VIEW'],
    rides: ['RIDER_PORTAL_TRIP_VIEW'],
    billing: ['RIDER_PORTAL_BILLING_VIEW'],
    profile: ['RIDER_PORTAL_TRIP_VIEW'],
    notifications: ['NOTIFICATION_VIEW'],
  },
  '(guardian)': {
    index: ['GUARDIAN_PORTAL_TRIP_VIEW'],
    rides: ['GUARDIAN_PORTAL_TRIP_VIEW'],
    riders: ['GUARDIAN_PORTAL_LINKED_RIDER_VIEW'],
    billing: ['GUARDIAN_PORTAL_BILLING_VIEW'],
    profile: ['GUARDIAN_PORTAL_TRIP_VIEW'],
    notifications: ['NOTIFICATION_VIEW'],
  },
};

export function mobileCanAccessPage(session: AuthSession | null, role: MobileRoleGroup, page: string): boolean {
  if (mobileRoleGroup(session) !== role || session?.identity.mustChangePassword || session?.identity.mfaEnrollmentRequired) return false;
  const required = PAGE_PERMISSIONS[role][page];
  return required !== undefined && hasAnyPermission(session, required);
}

export function mobileDefaultRoute(session: AuthSession | null): string {
  if (!session) return '/(auth)/login';
  if (session.identity.mustChangePassword) return '/(auth)/change-password';
  if (session.identity.mfaEnrollmentRequired) return '/(auth)/mfa-required';
  const role = mobileRoleGroup(session);
  if (!role) return '/unsupported';
  const candidates: Record<MobileRoleGroup, Array<[string, string]>> = {
    '(driver)': [['index', '/(driver)'], ['routes', '/(driver)/routes'], ['payments', '/(driver)/payments'],
      ['compliance', '/(driver)/compliance'], ['vehicle', '/(driver)/vehicle'], ['notifications', '/(driver)/notifications'],
      ['profile', '/(driver)/profile']],
    '(rider)': [['index', '/(rider)'], ['rides', '/(rider)/rides'], ['billing', '/(rider)/billing'],
      ['notifications', '/(rider)/notifications'], ['profile', '/(rider)/profile']],
    '(guardian)': [['index', '/(guardian)'], ['rides', '/(guardian)/rides'], ['riders', '/(guardian)/riders'],
      ['billing', '/(guardian)/billing'], ['notifications', '/(guardian)/notifications'], ['profile', '/(guardian)/profile']],
  };
  return candidates[role].find(([page]) => mobileCanAccessPage(session, role, page))?.[1] ?? '/unsupported';
}
