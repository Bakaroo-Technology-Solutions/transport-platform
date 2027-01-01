import { describe, expect, it } from 'vitest';
import {
  canAccessScope,
  getDefaultRoute,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  isMobileOnlyAccount,
  resolvePostLoginRoute,
} from './access';
import type { AuthSession } from './types';
describe('unsupported web roles', () => {
  it.each(['ROLE_DRIVER', 'ROLE_RIDER', 'ROLE_GUARDIAN', 'DRIVER', 'RIDER', 'GUARDIAN'])(
    'denies every web workspace for %s, including mixed-role accounts',
    role => {
      for (const roles of [[role], [role, 'ROLE_TENANT_ADMIN']]) {
        const session = {identity: {tenantId:'tenant', roles, mustChangePassword:true}} as AuthSession;
        expect(isMobileOnlyAccount(session)).toBe(true);
        expect(getDefaultRoute(session)).toBe('/unauthorized');
        for (const scope of ['driver','rider','company','platform','organization'] as const) {
          expect(canAccessScope(session,scope)).toBe(false);
        }
        expect(resolvePostLoginRoute(session, '/portal/rider/rides')).toBe('/unauthorized');
      }
    },
  );
  it('does not send an authenticated viewer back into login', () => {
    const session: AuthSession = {
      accessToken: "test-token",
      tokenType: "Bearer",
      expiresInSeconds: 900,
      identity: {
        id: 1,
        email: "viewer@example.test",
        firstName: null,
        lastName: null,
        tenantId: "tenant",
        status: "ACTIVE",
        roles: ["ROLE_VIEWER"],
        effectivePermissions: [],
        mustChangePassword: false,
      },
    };
    expect(getDefaultRoute(session)).toBe('/unauthorized');
    expect(getDefaultRoute(null)).toBe('/login');
  });
});

describe("effective permission helpers", () => {
  const session = {
    identity: {
      tenantId: "tenant-a",
      roles: ["ROLE_TENANT_ADMIN"],
      effectivePermissions: ["RIDE_VIEW", "RIDE_CREATE"],
    },
  } as AuthSession;

  it("requires an explicit effective permission and does not infer it from roles", () => {
    expect(hasPermission(session, "RIDE_VIEW")).toBe(true);
    expect(hasPermission(session, "RIDE_DELETE")).toBe(false);
    expect(hasPermission({ ...session, identity: { ...session.identity, effectivePermissions: [] } }, "RIDE_VIEW")).toBe(false);
  });

  it("supports any/all checks and denies missing sessions", () => {
    expect(hasAnyPermission(session, ["RIDE_DELETE", "RIDE_VIEW"])).toBe(true);
    expect(hasAllPermissions(session, ["RIDE_VIEW", "RIDE_CREATE"])).toBe(true);
    expect(hasAllPermissions(session, ["RIDE_VIEW", "RIDE_DELETE"])).toBe(false);
    expect(hasAnyPermission(null, ["RIDE_VIEW"])).toBe(false);
  });
});
