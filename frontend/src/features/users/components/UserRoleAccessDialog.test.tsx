import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { UserRoleAccessDialog } from "./UserRoleAccessDialog";

const roleApiMocks = vi.hoisted(() => ({
  listUserRoles: vi.fn(),
  getUserEffectivePermissions: vi.fn(),
  getUserHistory: vi.fn(),
  getUserPendingRequests: vi.fn(),
  assignRoles: vi.fn(),
  revokeRole: vi.fn(),
}));
const toastMocks = vi.hoisted(() => ({ showError: vi.fn(), showSuccess: vi.fn() }));
vi.mock("../../roles/api/rolesApi", () => ({ rolesApi: roleApiMocks }));
vi.mock("../../../shared/providers/ToastProvider", () => ({
  useToast: () => toastMocks,
}));

const user = {
  id: 17,
  tenantId: "tenant-a",
  firstName: "Avery",
  lastName: "Taylor",
  email: "avery@example.test",
  status: "ACTIVE",
  roles: ["ROLE_DISPATCHER"],
  portalSubjectType: null,
  portalSubjectId: null,
  lastLoginAt: null,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

const tenantRole = {
  id: 21,
  roleKey: "tenant:tenant-a:custom:21",
  templateKey: null,
  tenantId: "tenant-a",
  scope: "TENANT" as const,
  name: "Dispatcher",
  description: "Dispatch rides.",
  systemRole: true,
  active: true,
  assignable: true,
  permissionKeys: ["DISPATCH_BOARD_VIEW"],
  activeAssignmentCount: 1,
  version: 0,
};

const platformRole = {
  ...tenantRole,
  id: 31,
  roleKey: "platform:admin",
  tenantId: null,
  scope: "PLATFORM" as const,
  name: "Platform Admin",
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("does not fetch protected user role data without role-view permission", () => {
  render(
    <UserRoleAccessDialog
      open
      user={user}
      scope="company"
      availableRoles={[tenantRole]}
      canViewRoles={false}
      canAssignRoles={false}
      canRevokeRoles={false}
      canViewAudit={false}
      onClose={vi.fn()}
      onChanged={vi.fn()}
    />,
  );
  expect(roleApiMocks.listUserRoles).not.toHaveBeenCalled();
  expect(roleApiMocks.getUserEffectivePermissions).not.toHaveBeenCalled();
  expect(screen.getByText(/do not have permission to view this user/)).toBeTruthy();
});

it("excludes platform roles from company assignment options", async () => {
  roleApiMocks.listUserRoles.mockResolvedValue([platformRole]);
  roleApiMocks.getUserEffectivePermissions.mockResolvedValue({
    userId: 17,
    tenantId: "tenant-a",
    permissionKeys: [],
  });
  roleApiMocks.getUserHistory.mockResolvedValue([]);
  roleApiMocks.getUserPendingRequests.mockResolvedValue([]);

  render(
    <UserRoleAccessDialog
      open
      user={user}
      scope="company"
      availableRoles={[tenantRole, platformRole]}
      canViewRoles
      canAssignRoles
      canRevokeRoles
      canViewAudit
      onClose={vi.fn()}
      onChanged={vi.fn()}
    />,
  );

  fireEvent.mouseDown(await screen.findByRole("combobox", { name: "Available roles" }));
  expect(await screen.findByRole("option", { name: /Dispatcher/ })).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole("option", { name: /Platform Admin/ })).toBeNull());
  expect(screen.queryByText("Platform Admin")).toBeNull();
});

it("submits selected roles with a reason and displays persisted pending approval", async () => {
  roleApiMocks.listUserRoles.mockResolvedValue([]);
  roleApiMocks.getUserEffectivePermissions.mockResolvedValue({
    userId: 17,
    tenantId: "tenant-a",
    permissionKeys: [],
  });
  roleApiMocks.getUserHistory.mockResolvedValue([]);
  roleApiMocks.assignRoles.mockResolvedValue([
    {
      userId: 17,
      roleId: 21,
      assignmentStatus: null,
      requestKey: "approval-21",
      approvalRequired: true,
    },
  ]);
  roleApiMocks.getUserPendingRequests
    .mockResolvedValueOnce([])
    .mockResolvedValue([
      {
        id: 41,
        requestKey: "approval-21",
        tenantId: "tenant-a",
        scope: "TENANT",
        roleId: 21,
        targetUserId: 17,
        requesterUserId: 9,
        reviewerUserId: null,
        action: "ASSIGN",
        status: "PENDING",
        reason: "NEW_EMPLOYEE",
        reasonText: null,
        requestedAt: "2026-01-02T03:04:00Z",
        reviewedAt: null,
      },
    ]);

  render(
    <UserRoleAccessDialog
      open
      user={user}
      scope="company"
      availableRoles={[tenantRole, platformRole]}
      canViewRoles
      canAssignRoles
      canRevokeRoles
      canViewAudit
      onClose={vi.fn()}
      onChanged={vi.fn()}
    />,
  );
  fireEvent.mouseDown(await screen.findByRole("combobox", { name: "Available roles" }));
  fireEvent.click(await screen.findByRole("option", { name: /Dispatcher/ }));
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape", code: "Escape" });
  fireEvent.click(screen.getByRole("button", { name: "Assign selected roles" }));

  await waitFor(() => expect(roleApiMocks.assignRoles).toHaveBeenCalledWith(
    "company",
    17,
    { roleIds: [21], reason: "NEW_EMPLOYEE", reasonText: undefined },
  ));
  expect(await screen.findByText(/Pending approval status/)).toBeTruthy();
  expect(screen.getByText(/Dispatcher assign requested/)).toBeTruthy();
});

it("requires revoke reason details when Other is selected", async () => {
  roleApiMocks.listUserRoles.mockResolvedValue([tenantRole]);
  roleApiMocks.getUserEffectivePermissions.mockResolvedValue({
    userId: 17,
    tenantId: "tenant-a",
    permissionKeys: [],
  });
  roleApiMocks.getUserHistory.mockResolvedValue([]);
  roleApiMocks.getUserPendingRequests.mockResolvedValue([]);

  render(
    <UserRoleAccessDialog
      open
      user={user}
      scope="company"
      availableRoles={[tenantRole]}
      canViewRoles
      canAssignRoles
      canRevokeRoles
      canViewAudit
      onClose={vi.fn()}
      onChanged={vi.fn()}
    />,
  );

  fireEvent.click(await screen.findByRole("button", { name: "Revoke" }));
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Revoke reason" }));
  fireEvent.click(await screen.findByRole("option", { name: "Other" }));
  fireEvent.click(screen.getByRole("button", { name: "Revoke role" }));

  await waitFor(() => expect(roleApiMocks.revokeRole).not.toHaveBeenCalled());
});
