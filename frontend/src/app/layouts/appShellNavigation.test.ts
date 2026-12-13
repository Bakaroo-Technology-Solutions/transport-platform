import { describe, expect, it } from "vitest";
import { buildAppShellView, canAccessShellPath, findAppShellNavItemForPath } from "./appShellNavigation";
import type { AuthSession } from "../../features/auth/types";

function session(role: string) {
  return { identity: { id: 5, tenantId: "tenant-a", roles: [role] } } as AuthSession;
}

describe("company organization navigation", () => {
  it("exposes the management route to tenant admins and dispatchers only", () => {
    for (const role of ["ROLE_TENANT_ADMIN", "ROLE_DISPATCHER"]) {
      expect(canAccessShellPath(session(role), null, "/company/organizations")).toBe(true);
      expect(findAppShellNavItemForPath("/company/organizations", buildAppShellView(session(role), null).sections)?.label).toBe("Organizations");
    }
    expect(canAccessShellPath(session("ROLE_BILLING_ADMIN"), null, "/company/organizations")).toBe(false);
    expect(canAccessShellPath(session("ROLE_COMPLIANCE_ADMIN"), null, "/company/organizations")).toBe(false);
  });

  it("keeps the organization navigation entry unique", () => {
    const items = buildAppShellView(session("ROLE_TENANT_ADMIN"), null).sections.flatMap(section => section.items);
    expect(items.filter(item => item.to === "/company/organizations")).toHaveLength(1);
  });
});
