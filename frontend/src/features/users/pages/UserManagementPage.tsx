import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
} from "@mui/material";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import PauseCircleRoundedIcon from "@mui/icons-material/PauseCircleRounded";
import PersonOffRoundedIcon from "@mui/icons-material/PersonOffRounded";
import PersonAddRoundedIcon from "@mui/icons-material/PersonAddRounded";
import ManageAccountsRoundedIcon from "@mui/icons-material/ManageAccountsRounded";
import { getRoleLabel, isPlatformAdmin } from "../../auth/access";
import { useAuth } from "../../auth/context/AuthContext";
import {
  rolesApi,
  type ManagedRole,
  type RoleCatalogItem,
} from "../../roles/api/rolesApi";
import { AdminFilterBar } from "../../../shared/components/AdminFilterBar";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { WorkspacePage } from "../../../shared/components/WorkspacePage";
import { DataTableShell } from "../../../shared/components/DataTableShell";
import { StatusChip } from "../../../shared/components/StatusChip";
import { TableActionButton } from "../../../shared/components/TableActionButton";
import { useToast } from "../../../shared/providers/ToastProvider";
import { formatDateTime } from "../../../shared/utils/format";
import { normalizeBusinessError, type BusinessError } from "../../../shared/api/businessError";
import { BusinessErrorState } from "../../../shared/components/BusinessErrorState";
import { UserUpsertDialog } from "../components/UserUpsertDialog";
import { UserRoleAccessDialog } from "../components/UserRoleAccessDialog";
import {
  usersApi,
  type UserRecord,
  type UserScope,
  type UserUpsertPayload,
} from "../api/usersApi";
import { tenantsApi } from "../../tenants/api/tenantsApi";

const userStatuses = ["", "ACTIVE", "INVITED", "SUSPENDED", "DEACTIVATED"];

export function UserManagementPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { session, hasPermission } = useAuth();
  const platformAdmin = isPlatformAdmin(session);
  const scope: UserScope = platformAdmin ? "platform" : "company";
  const permissionFor = (platform: string, company: string) =>
    hasPermission(platformAdmin ? platform : company);
  const canViewUsers = permissionFor("PLATFORM_USER_VIEW", "USER_VIEW");
  const canViewRoles = hasPermission("ROLE_VIEW");
  const canAssignRoles =
    hasPermission("ROLE_ASSIGN");
  const canRevokeRoles = hasPermission("ROLE_REVOKE");
  const canViewRoleAudit = hasPermission("AUDIT_LOG_VIEW");
  const canBootstrapUserRole =
    permissionFor("PLATFORM_USER_ASSIGN_ROLE", "USER_ASSIGN_ROLE") &&
    canViewRoles &&
    canAssignRoles;
  const canCreateUser =
    permissionFor("PLATFORM_USER_CREATE", "USER_CREATE") && canBootstrapUserRole;
  const canUpdateUser = permissionFor("PLATFORM_USER_UPDATE", "USER_UPDATE");
  const canResetPassword = permissionFor(
    "PLATFORM_USER_RESET_PASSWORD",
    "USER_RESET_PASSWORD",
  );
  const canActivateUser = permissionFor("PLATFORM_USER_UPDATE", "USER_REACTIVATE");
  const canSuspendUser = permissionFor("PLATFORM_USER_SUSPEND", "USER_SUSPEND");
  const canDeactivateUser = permissionFor(
    "PLATFORM_USER_DEACTIVATE",
    "USER_DEACTIVATE",
  );
  const { showError, showSuccess } = useToast();
  const [items, setItems] = useState<UserRecord[]>([]);
  const [tenantNamesById, setTenantNamesById] = useState<Record<string, string>>({});
  const [roles, setRoles] = useState<RoleCatalogItem[]>([]);
  const [managedRoles, setManagedRoles] = useState<ManagedRole[]>([]);
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const [role, setRole] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<BusinessError | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserRecord | null>(null);
  const [accessUser, setAccessUser] = useState<UserRecord | null>(null);
  const [initialDraft, setInitialDraft] = useState<Partial<UserUpsertPayload> | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusAction, setStatusAction] = useState<{
    type: "activate" | "suspend" | "deactivate";
    user: UserRecord;
  } | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  async function loadRoles() {
    if (!canViewRoles) {
      setRoles([]);
      setManagedRoles([]);
      return;
    }
    try {
      const [legacyRoles, currentRoles] = await Promise.all([
        rolesApi.list(scope),
        rolesApi.listManaged(scope),
      ]);
      setRoles(
        legacyRoles.filter(
          (item) => item.assignable && (scope === "platform" || item.scope === "TENANT"),
        ),
      );
      setManagedRoles(
        currentRoles.filter((item) => scope === "platform" || item.scope === "TENANT"),
      );
    } catch (loadError) {
      setRoles([]);
      setManagedRoles([]);
      setError(normalizeBusinessError(loadError, "Available roles could not be loaded."));
    }
  }

  async function loadUsers() {
    if (!canViewUsers) {
      setItems([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await usersApi.search(scope, {
        keyword,
        status,
        role,
        tenantId,
        page,
        size,
      });
      setItems(response.items);
      setTotal(response.totalElements);
      void resolveTenantNames(response.items);
    } catch (loadError) {
      setError(normalizeBusinessError(loadError, "Users could not be loaded."));
    } finally {
      setLoading(false);
    }
  }

  async function resolveTenantNames(records: UserRecord[]) {
    if (!platformAdmin || !hasPermission("PLATFORM_TENANT_VIEW")) {
      return;
    }

    const tenantIds = Array.from(
      new Set(
        records
          .map((record) => record.tenantId)
          .filter((value): value is string => Boolean(value && value.trim())),
      ),
    );

    const missingTenantIds = tenantIds.filter((id) => !tenantNamesById[id]);
    if (missingTenantIds.length === 0) {
      return;
    }

    const resolvedEntries = await Promise.all(
      missingTenantIds.map(async (id) => {
        try {
          const tenant = await tenantsApi.getById(id);
          return [id, tenant.companyName || tenant.legalName || id] as const;
        } catch {
          return [id, id] as const;
        }
      }),
    );

    setTenantNamesById((current) => {
      const next = { ...current };
      for (const [id, name] of resolvedEntries) {
        next[id] = name;
      }
      return next;
    });
  }

  function renderTenantLabel(item: UserRecord) {
    if (!item.tenantId) {
      return "Platform";
    }
    return tenantNamesById[item.tenantId] ?? item.tenantId;
  }

  useEffect(() => {
    void loadRoles();
  }, [scope, canViewRoles]);

  useEffect(() => {
    if (canViewUsers) void loadUsers();
    else {
      setItems([]);
      setTotal(0);
      setLoading(false);
    }
  }, [canViewUsers, scope, keyword, status, role, tenantId, page, size]);

  useEffect(() => {
    if (scope !== "platform" || !canCreateUser) {
      return;
    }

    if (searchParams.get("create") !== "1") {
      return;
    }

    const requestedTenantId = searchParams.get("tenantId") ?? "";
    const requestedRole = searchParams.get("role") ?? "ROLE_TENANT_ADMIN";

    setSelectedUser(null);
    setInitialDraft({
      tenantId: requestedTenantId,
      status: "ACTIVE",
      roles: [requestedRole],
    });
    setDialogOpen(true);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("create");
    nextParams.delete("tenantId");
    nextParams.delete("role");
    setSearchParams(nextParams, { replace: true });
  }, [scope, canCreateUser, searchParams, setSearchParams]);

  async function handleSubmit(payload: UserUpsertPayload) {
    if (selectedUser ? !canUpdateUser : !canCreateUser) {
      showError(new Error("You do not have permission to change user access."), "User changes are not permitted.");
      return;
    }
    setSaving(true);
    try {
      if (selectedUser) {
        await usersApi.update(scope, selectedUser.id, payload);
        showSuccess("User updated successfully.");
      } else {
        await usersApi.create(scope, payload);
        showSuccess("User created successfully.");
      }
      setDialogOpen(false);
      setSelectedUser(null);
      setInitialDraft(null);
      await loadUsers();
    } catch (saveError) {
      showError(saveError, "The user change could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function handleResetPassword(password: string) {
    if (!selectedUser || !canResetPassword) {
      return;
    }
    setSaving(true);
    try {
      await usersApi.resetPassword(scope, selectedUser.id, { password });
      showSuccess("Temporary password set successfully. The user must change it after login.");
      await loadUsers();
    } catch (error) {
      showError(error, "The user password could not be reset.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange() {
    if (!statusAction) {
      return;
    }
    if (
      (statusAction.type === "activate" && !canActivateUser) ||
      (statusAction.type === "suspend" && !canSuspendUser) ||
      (statusAction.type === "deactivate" && !canDeactivateUser)
    ) {
      showError(new Error("You do not have permission to change this user status."), "User status changes are not permitted.");
      setStatusAction(null);
      return;
    }

    setStatusLoading(true);
    try {
      if (statusAction.type === "activate") {
        await usersApi.activate(scope, statusAction.user.id);
      } else if (statusAction.type === "suspend") {
        await usersApi.suspend(scope, statusAction.user.id);
      } else {
        await usersApi.deactivate(scope, statusAction.user.id);
      }
      showSuccess("User status updated successfully.");
      setStatusAction(null);
      await loadUsers();
    } catch (statusError) {
      showError(statusError, "The user status action could not be completed.");
    } finally {
      setStatusLoading(false);
    }
  }

  return (
    <WorkspacePage
        eyebrow={
          platformAdmin ? "Platform Administration" : "Company Administration"
        }
        title="User Management"
        description={
          platformAdmin
            ? "Manage platform and tenant users, assign governed roles, and enforce account lifecycle states across the SaaS portfolio."
            : "Manage your tenant’s administrators and operators while keeping role assignment inside tenant-safe boundaries."
        }
        primaryAction={canCreateUser ? { label: "Create User", onClick: () => {
            setSelectedUser(null);
            setInitialDraft(null);
            setDialogOpen(true);
          } } : undefined}
      >

      <AdminFilterBar>
        <TextField
          label="Search"
          placeholder="Search by name or email"
          value={keyword}
          onChange={(event) => {
            setPage(0);
            setKeyword(event.target.value);
          }}
        />
        <TextField
          label="Status"
          select
          value={status}
          onChange={(event) => {
            setPage(0);
            setStatus(event.target.value);
          }}
          sx={{ minWidth: 180 }}
        >
          {userStatuses.map((option) => (
            <MenuItem key={option || "all"} value={option}>
              {option || "All statuses"}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          label="Role"
          select
          value={role}
          onChange={(event) => {
            setPage(0);
            setRole(event.target.value);
          }}
          sx={{ minWidth: 200 }}
        >
          <MenuItem value="">All roles</MenuItem>
          {roles.map((item) => (
            <MenuItem key={item.name} value={item.name}>
              {item.displayName}
            </MenuItem>
          ))}
        </TextField>
        {platformAdmin ? (
          <TextField
            label="Tenant ID"
            value={tenantId}
            onChange={(event) => {
              setPage(0);
              setTenantId(event.target.value);
            }}
          />
        ) : null}
      </AdminFilterBar>

      {error ? <BusinessErrorState error={error} onRetry={() => void loadUsers()} /> : null}

      <DataTableShell loading={loading} empty={items.length === 0} emptyTitle="No users found" emptyDescription="Adjust the filters or create a new user to start managing access." pagination={<TablePagination component="div" count={total} page={page} rowsPerPage={size} onPageChange={(_, nextPage) => setPage(nextPage)} onRowsPerPageChange={(event) => { setSize(Number(event.target.value)); setPage(0); }} />}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Name</TableCell>
                    <TableCell>Email</TableCell>
                    {platformAdmin ? <TableCell>Tenant</TableCell> : null}
                    <TableCell>Roles</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Last Login</TableCell>
                    <TableCell>Updated</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id} hover>
                      <TableCell>
                        {item.firstName} {item.lastName}
                      </TableCell>
                      <TableCell>{item.email}</TableCell>
                      {platformAdmin ? (
                        <TableCell>{renderTenantLabel(item)}</TableCell>
                      ) : null}
                      <TableCell>
                        {item.roles.map(getRoleLabel).join(", ")}
                      </TableCell>
                      <TableCell>
                        <StatusChip value={item.status} />
                      </TableCell>
                      <TableCell>
                        {item.lastLoginAt
                          ? formatDateTime(item.lastLoginAt)
                          : "Never"}
                      </TableCell>
                      <TableCell>{formatDateTime(item.updatedAt)}</TableCell>
                      <TableCell align="right">
                        {canUpdateUser ? <TableActionButton
                          title="Edit user"
                          onClick={() => {
                            setSelectedUser(item);
                            setDialogOpen(true);
                          }}
                        >
                          <EditRoundedIcon />
                        </TableActionButton> : null}
                        {canActivateUser && item.status !== "ACTIVE" ? (
                          <TableActionButton
                            title="Activate user"
                            onClick={() =>
                              setStatusAction({ type: "activate", user: item })
                            }
                          >
                            <PersonAddRoundedIcon />
                          </TableActionButton>
                        ) : null}
                        {canSuspendUser &&
                        (item.status === "ACTIVE" || item.status === "INVITED") ? (
                          <TableActionButton
                            title="Suspend user"
                            onClick={() =>
                              setStatusAction({ type: "suspend", user: item })
                            }
                          >
                            <PauseCircleRoundedIcon />
                          </TableActionButton>
                        ) : null}
                        {canDeactivateUser && item.status !== "DEACTIVATED" ? (
                          <TableActionButton
                            title="Deactivate user"
                            onClick={() =>
                              setStatusAction({
                                type: "deactivate",
                                user: item,
                              })
                            }
                          >
                            <PersonOffRoundedIcon />
                          </TableActionButton>
                        ) : null}
                        {canViewRoles ? (
                          <TableActionButton
                            title="Manage user roles and permissions"
                            onClick={() => setAccessUser(item)}
                          >
                            <ManageAccountsRoundedIcon />
                          </TableActionButton>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
      </DataTableShell>

      <UserUpsertDialog
        open={dialogOpen}
        scope={scope}
        roles={roles}
        canAssignRoles={canBootstrapUserRole && !selectedUser}
        user={selectedUser}
        loading={saving}
        onClose={() => {
          setDialogOpen(false);
          setSelectedUser(null);
          setInitialDraft(null);
        }}
        initialDraft={initialDraft}
        onSubmit={handleSubmit}
        onResetPassword={selectedUser && canResetPassword ? handleResetPassword : undefined}
      />

      {canViewRoles ? (
        <UserRoleAccessDialog
          open={Boolean(accessUser)}
          user={accessUser}
          scope={scope}
          availableRoles={managedRoles}
          canViewRoles={canViewRoles}
          canAssignRoles={canAssignRoles}
          canRevokeRoles={canRevokeRoles}
          canViewAudit={canViewRoleAudit}
          onClose={() => setAccessUser(null)}
          onChanged={() => {
            void loadUsers();
            void loadRoles();
          }}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(statusAction)}
        title="Confirm User Status Change"
        description={`Apply the ${statusAction?.type ?? "selected"} action to ${statusAction?.user.firstName ?? "this user"} ${statusAction?.user.lastName ?? ""}?`}
        confirmLabel={
          statusAction?.type
            ? statusAction.type[0].toUpperCase() + statusAction.type.slice(1)
            : "Confirm"
        }
        loading={statusLoading}
        onCancel={() => setStatusAction(null)}
        onConfirm={handleStatusChange}
      />
    </WorkspacePage>
  );
}
