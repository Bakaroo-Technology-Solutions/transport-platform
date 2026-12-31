import { describe, expect, it } from "vitest";
import { buildAppShellView, canAccessShellPath, findAppShellNavItemForPath } from "./appShellNavigation";
import type { AuthSession } from "../../features/auth/types";
import type { RuntimeModuleAccess } from "../../features/runtime/api/runtimeApi";

function session(role: string, effectivePermissions: string[] = []) {
  return {
    identity: { id: 5, tenantId: "tenant-a", roles: [role], effectivePermissions },
  } as AuthSession;
}

describe("company partner navigation", () => {
  const partnerPermissions = ["ORGANIZATION_VIEW", "CONTRACT_VIEW", "SERVICE_AREA_VIEW"];
  const partnerRoutes = [
    ["/company/organizations", "Organizations"],
    ["/company/contracts", "Contracts"],
    ["/company/service-areas", "Service Areas"],
  ] as const;

  it("exposes partner pages only when each explicit view permission is present", () => {
    for (const [path, label] of partnerRoutes) {
      const permitted = session("ROLE_DISPATCHER", partnerPermissions);
      expect(canAccessShellPath(permitted, null, path)).toBe(true);
      expect(findAppShellNavItemForPath(path, buildAppShellView(permitted, null).sections)?.label).toBe(label);
      expect(canAccessShellPath(session("ROLE_TENANT_ADMIN"), null, path)).toBe(false);
      expect(canAccessShellPath(session("ROLE_BILLING_ADMIN", ["INVOICE_VIEW"]), null, path)).toBe(false);
    }
  });

  it("keeps each permitted partner navigation entry unique", () => {
    const items = buildAppShellView(session("ROLE_TENANT_ADMIN", partnerPermissions), null).sections.flatMap(section => section.items);
    for (const [path] of partnerRoutes) expect(items.filter(item => item.to === path)).toHaveLength(1);
  });

  it("does not grant module navigation when entitlement state is unavailable", () => {
    const rideAccess = session("ROLE_DISPATCHER", ["RIDE_VIEW"]);
    expect(canAccessShellPath(rideAccess, null, "/company/rides")).toBe(false);
    expect(canAccessShellPath(
      rideAccess,
      { dispatch: true } as RuntimeModuleAccess,
      "/company/rides",
    )).toBe(true);
  });
});
