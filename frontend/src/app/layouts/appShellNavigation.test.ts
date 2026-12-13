import { describe, expect, it } from "vitest";
import { buildAppShellView, canAccessShellPath, findAppShellNavItemForPath } from "./appShellNavigation";
import type { AuthSession } from "../../features/auth/types";

function session(role: string) {
  return { identity: { id: 5, tenantId: "tenant-a", roles: [role] } } as AuthSession;
}

describe("company partner navigation", () => {
  const partnerRoutes = [
    ["/company/organizations", "Organizations"],
    ["/company/contracts", "Contracts"],
    ["/company/service-areas", "Service Areas"],
  ] as const;

  it("exposes partner management to tenant admins and dispatchers only", () => {
    for (const [path, label] of partnerRoutes) {
      for (const role of ["ROLE_TENANT_ADMIN", "ROLE_DISPATCHER"]) {
        expect(canAccessShellPath(session(role), null, path)).toBe(true);
        expect(findAppShellNavItemForPath(path, buildAppShellView(session(role), null).sections)?.label).toBe(label);
      }
      expect(canAccessShellPath(session("ROLE_BILLING_ADMIN"), null, path)).toBe(false);
      expect(canAccessShellPath(session("ROLE_COMPLIANCE_ADMIN"), null, path)).toBe(false);
    }
  });

  it("keeps each partner navigation entry unique", () => {
    const items = buildAppShellView(session("ROLE_TENANT_ADMIN"), null).sections.flatMap(section => section.items);
    for (const [path] of partnerRoutes) expect(items.filter(item => item.to === path)).toHaveLength(1);
  });
});
