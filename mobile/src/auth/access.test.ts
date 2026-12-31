import { hasAllPermissions, hasAnyPermission, hasPermission, isValidAuthSession, mobileCanAccessPage, mobileDefaultRoute, mobileRoleGroup } from './access';
import type { AuthSession } from './types';
function session(role: string, mustChangePassword = false): AuthSession {
  const permission = role === 'ROLE_DRIVER' ? 'DRIVER_PORTAL_ASSIGNMENT_VIEW'
    : role === 'ROLE_GUARDIAN' ? 'GUARDIAN_PORTAL_TRIP_VIEW' : 'RIDER_PORTAL_TRIP_VIEW';
  return {
    accessToken: 'access-token', refreshToken: 'refresh-token', tokenType: 'Bearer', expiresInSeconds: 3600,
    identity: { id: 1, tenantId: 'tenant-a', email: 'user@example.test', firstName: null, lastName: null,
      status: 'ACTIVE', roles: [role], mustChangePassword, effectivePermissions: [permission] },
  };
}
it('does not treat platform or tenant administrators as mobile portal identities', () => {
  expect(mobileRoleGroup(session('ROLE_PLATFORM_ADMIN'))).toBeNull();
  expect(mobileRoleGroup(session('ROLE_TENANT_ADMIN'))).toBeNull();
  expect(mobileRoleGroup({ ...session('ROLE_DRIVER'), identity: { ...session('ROLE_DRIVER').identity, tenantId: null } })).toBeNull();
});
it('requires password replacement before entering a portal', () => {
  expect(mobileDefaultRoute(session('ROLE_DRIVER', true))).toBe('/(auth)/change-password');
  expect(mobileDefaultRoute(session('ROLE_DRIVER'))).toBe('/(driver)');
  expect(mobileDefaultRoute(session('ROLE_GUARDIAN'))).toBe('/(guardian)');
  expect(mobileDefaultRoute(session('ROLE_RIDER'))).toBe('/(rider)');
  expect(mobileDefaultRoute(session('ROLE_RIDER', true))).toBe('/(auth)/change-password');
});

it('routes signed-in web-only roles to a sign-out-capable support screen', () => {
  expect(mobileDefaultRoute(session('ROLE_TENANT_ADMIN'))).toBe('/unsupported');
  expect(mobileDefaultRoute(session('ROLE_VIEWER'))).toBe('/unsupported');
  expect(mobileDefaultRoute(null)).toBe('/(auth)/login');
});

it('fails closed for ambiguous operational roles instead of mixing portals', () => {
  const mixed = session('ROLE_DRIVER');
  mixed.identity.roles.push('ROLE_GUARDIAN');
  expect(mobileRoleGroup(mixed)).toBeNull();
  expect(mobileDefaultRoute(mixed)).toBe('/unsupported');
  const mixedStaff = { ...session('ROLE_DRIVER'), identity: { ...session('ROLE_DRIVER').identity, roles: ['ROLE_DRIVER', 'ROLE_PLATFORM_ADMIN'] } };
  expect(mobileRoleGroup(mixedStaff)).toBe('(driver)');
  expect(mobileCanAccessPage(mixedStaff, '(driver)', 'rides')).toBe(true);
  expect(mobileCanAccessPage(mixedStaff, '(rider)', 'rides')).toBe(false);
  expect(mobileDefaultRoute({ ...mixedStaff, identity: { ...mixedStaff.identity, mfaEnrollmentRequired: true } })).toBe('/(auth)/mfa-required');
});
it('validates authoritative permissions and guards routes without granting role-based fallbacks', () => {
  const driver = session('ROLE_DRIVER');
  expect(isValidAuthSession(driver)).toBe(true);
  expect(hasPermission(driver, 'DRIVER_PORTAL_ASSIGNMENT_VIEW')).toBe(true);
  expect(hasAnyPermission(driver, ['DRIVER_PORTAL_COMPLIANCE_VIEW', 'DRIVER_PORTAL_ASSIGNMENT_VIEW'])).toBe(true);
  expect(hasAllPermissions(driver, ['DRIVER_PORTAL_ASSIGNMENT_VIEW', 'DRIVER_PORTAL_COMPLIANCE_VIEW'])).toBe(false);
  expect(mobileCanAccessPage(driver, '(driver)', 'rides')).toBe(true);
  expect(mobileCanAccessPage(driver, '(driver)', 'compliance')).toBe(false);
  expect(mobileCanAccessPage({ ...driver, identity: { ...driver.identity, roles: ['ROLE_DRIVER', 'ROLE_TENANT_ADMIN'] } }, '(driver)', 'rides')).toBe(true);
  expect(isValidAuthSession({ ...driver, identity: { ...driver.identity, effectivePermissions: undefined } })).toBe(false);
});
it('rejects malformed stored identities without crashing', () => {
  expect(mobileRoleGroup({ identity: null } as unknown as AuthSession)).toBeNull();
  expect(mobileRoleGroup({ identity: { tenantId: 'a', roles: [null] } } as unknown as AuthSession)).toBeNull();
});
