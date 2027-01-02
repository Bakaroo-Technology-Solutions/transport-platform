import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { RoleManagementPage } from "./RoleManagementPage";

const authState = vi.hoisted(() => ({ permissions: [] as string[] }));
const roleApiMocks = vi.hoisted(() => ({
  listManaged: vi.fn(),
  listManagedPermissions: vi.fn(),
  listPendingRequests: vi.fn(),
  listRoleUsers: vi.fn(),
  getRoleHistory: vi.fn(),
  createTenantRole: vi.fn(),
  updateTenantRole: vi.fn(),
  setTenantRoleActive: vi.fn(),
  approveRequest: vi.fn(),
  rejectRequest: vi.fn(),
}));
vi.mock("../../auth/context/AuthContext", () => ({
  useAuth: () => ({
    session: {
      identity: {
        id: 1,
        tenantId: "tenant-a",
        roles: ["ROLE_TENANT_ADMIN"],
        effectivePermissions: authState.permissions,
      },
    },
    hasPermission: (permission: string) => authState.permissions.includes(permission),
  }),
}));
vi.mock("../api/rolesApi", () => ({ rolesApi: roleApiMocks }));
vi.mock("../../../shared/providers/ToastProvider", () => ({
  useToast: () => ({ showError: vi.fn(), showSuccess: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  authState.permissions = [];
  vi.clearAllMocks();
});

it("does not fetch role catalog data or expose actions without role-view permission", () => {
  render(<RoleManagementPage />);
  expect(roleApiMocks.listManaged).not.toHaveBeenCalled();
  expect(roleApiMocks.listManagedPermissions).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Create role" })).toBeNull();
  expect(screen.getByText(/do not have permission to view roles/)).toBeTruthy();
});

it("shows only delegable permissions in the custom role editor", async () => {
  authState.permissions = ["ROLE_VIEW", "ROLE_CREATE", "RIDE_VIEW"];
  roleApiMocks.listManaged.mockResolvedValue([
    {
      id: 8,
      roleKey: "tenant:tenant-a:custom:8",
      templateKey: null,
      tenantId: "tenant-a",
      scope: "TENANT",
      name: "Ride observer",
      description: "Read assigned ride records.",
      systemRole: false,
      active: true,
      assignable: true,
      permissionKeys: ["RIDE_VIEW"],
      activeAssignmentCount: 2,
      version: 1,
    },
  ]);
  roleApiMocks.listManagedPermissions.mockResolvedValue([
    {
      name: "RIDE_VIEW",
      domain: "RIDES",
      operation: "VIEW",
      description: "View rides.",
      sensitivities: [],
    },
    {
      name: "INVOICE_VIEW",
      domain: "INVOICES",
      operation: "VIEW",
      description: "View invoices.",
      sensitivities: ["FINANCIAL"],
    },
  ]);

  render(<RoleManagementPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Create role" }));
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText("RIDE_VIEW · VIEW")).toBeTruthy();
  expect(within(dialog).queryByText("INVOICE_VIEW · VIEW")).toBeNull();
  fireEvent.click(within(dialog).getByRole("button", { name: /RIDES/ }));
  expect(within(dialog).getByRole("checkbox", {
    name: "Select all RIDES permissions",
  })).toBeTruthy();
});

it("groups role details permissions by business domain with search", async () => {
  authState.permissions = ["ROLE_VIEW"];
  roleApiMocks.listManaged.mockResolvedValue([
    {
      id: 8,
      roleKey: "tenant:tenant-a:custom:8",
      templateKey: null,
      tenantId: "tenant-a",
      scope: "TENANT",
      name: "Operations manager",
      description: "Manage operations.",
      systemRole: false,
      active: true,
      assignable: true,
      permissionKeys: ["RIDE_VIEW", "INVOICE_VIEW"],
      activeAssignmentCount: 2,
      version: 1,
    },
  ]);
  roleApiMocks.listManagedPermissions.mockResolvedValue([
    {
      name: "RIDE_VIEW",
      domain: "RIDES",
      operation: "VIEW",
      description: "View rides.",
      sensitivities: [],
    },
    {
      name: "INVOICE_VIEW",
      domain: "BILLING",
      operation: "VIEW",
      description: "View invoices.",
      sensitivities: ["FINANCIAL"],
    },
  ]);
  roleApiMocks.listRoleUsers.mockResolvedValue([]);
  roleApiMocks.getRoleHistory.mockResolvedValue([]);

  render(<RoleManagementPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Details" }));
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByRole("button", { name: /RIDES/ })).toBeTruthy();
  expect(within(dialog).getByRole("button", { name: /BILLING/ })).toBeTruthy();

  fireEvent.change(within(dialog).getByRole("textbox", { name: "Search permissions" }), {
    target: { value: "invoice" },
  });
  expect(within(dialog).queryByRole("button", { name: /RIDES/ })).toBeNull();
  expect(within(dialog).getByRole("button", { name: /BILLING/ })).toBeTruthy();
});
