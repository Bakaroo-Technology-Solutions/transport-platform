import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import { isPlatformAdmin } from "../../auth/access";
import { useAuth } from "../../auth/context/AuthContext";
import { EmptyState } from "../../../shared/components/EmptyState";
import { LoadingState } from "../../../shared/components/LoadingState";
import { PageCard } from "../../../shared/components/PageCard";
import { SectionHeader } from "../../../shared/components/SectionHeader";
import { getApiErrorMessage } from "../../../shared/api/client";
import { useToast } from "../../../shared/providers/ToastProvider";
import { RoleEditorDialog } from "../components/RoleEditorDialog";
import {
  rolesApi,
  type ManagedRole,
  type PermissionCatalogItem,
  type RoleAssignmentAudit,
  type RoleAssignmentReason,
  type RoleAssignmentRequest,
} from "../api/rolesApi";

const assignmentReasons: Array<{ value: RoleAssignmentReason; label: string }> = [
  { value: "NEW_EMPLOYEE", label: "New employee" },
  { value: "JOB_ROLE_CHANGE", label: "Job role change" },
  { value: "TEMPORARY_ACCESS", label: "Temporary access" },
  { value: "RESPONSIBILITY_CHANGE", label: "Responsibility change" },
  { value: "ACCESS_CORRECTION", label: "Access correction" },
  { value: "SECURITY_REMEDIATION", label: "Security remediation" },
  { value: "OFFBOARDING", label: "Offboarding" },
  { value: "OTHER", label: "Other" },
];

function formatValue(value: string) {
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function RoleManagementPage() {
  const { session, hasPermission } = useAuth();
  const platformAdmin = isPlatformAdmin(session);
  const scope = platformAdmin ? "platform" : "company";
  const canView = hasPermission("ROLE_VIEW");
  const canCreate = !platformAdmin && hasPermission("ROLE_CREATE");
  const canApprove = hasPermission("ROLE_APPROVE_ASSIGNMENT");
  const canViewAudit = hasPermission("AUDIT_LOG_VIEW");
  const { showError, showSuccess } = useToast();
  const [roles, setRoles] = useState<ManagedRole[]>([]);
  const [permissions, setPermissions] = useState<PermissionCatalogItem[]>([]);
  const [requests, setRequests] = useState<RoleAssignmentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [editorRole, setEditorRole] = useState<ManagedRole | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorSaving, setEditorSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [detailsRole, setDetailsRole] = useState<ManagedRole | null>(null);
  const [detailPermissionSearch, setDetailPermissionSearch] = useState("");
  const [detailUsers, setDetailUsers] = useState<
    Array<{
      userId: number;
      email: string;
      firstName: string;
      lastName: string;
      status: "ACTIVE" | "INACTIVE";
      reason: RoleAssignmentReason;
      reasonText: string | null;
      assignedAt: string;
      assignedByUserId: number;
    }>
  >([]);
  const [detailHistory, setDetailHistory] = useState<RoleAssignmentAudit[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [roleActiveAction, setRoleActiveAction] = useState<{
    role: ManagedRole;
    active: boolean;
  } | null>(null);
  const [activeReason, setActiveReason] =
    useState<RoleAssignmentReason>("ACCESS_CORRECTION");
  const [activeReasonText, setActiveReasonText] = useState("");
  const [activeSaving, setActiveSaving] = useState(false);
  const [decision, setDecision] = useState<{
    request: RoleAssignmentRequest;
    approve: boolean;
  } | null>(null);
  const [decisionReason, setDecisionReason] = useState("");
  const [decisionSaving, setDecisionSaving] = useState(false);

  const loadRoles = useCallback(async () => {
    if (!canView) {
      setRoles([]);
      setPermissions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [roleResponse, permissionResponse] = await Promise.all([
        rolesApi.listManaged(scope),
        rolesApi.listManagedPermissions(scope),
      ]);
      setRoles(roleResponse);
      setPermissions(permissionResponse);
    } catch (loadError) {
      setError(getApiErrorMessage(loadError, "Role catalog data could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [canView, scope]);

  const loadRequests = useCallback(async () => {
    if (!canApprove) {
      setRequests([]);
      setRequestError(null);
      return;
    }
    setRequestError(null);
    try {
      setRequests(await rolesApi.listPendingRequests(scope));
    } catch (loadError) {
      setRequestError(getApiErrorMessage(loadError, "Pending role requests could not be loaded."));
    }
  }, [canApprove, scope]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const rolesById = useMemo(
    () => new Map(roles.map((role) => [role.id, role])),
    [roles],
  );
  const permissionsByName = useMemo(
    () => new Map(permissions.map((permission) => [permission.name, permission])),
    [permissions],
  );
  const detailPermissionGroups = useMemo(() => {
    if (!detailsRole) return [];
    const query = detailPermissionSearch.trim().toLowerCase();
    const grouped = new Map<
      string,
      Array<{ name: string; operation: string; description: string; sensitivities: string[] }>
    >();

    for (const permissionKey of detailsRole.permissionKeys) {
      const permission = permissionsByName.get(permissionKey);
      const domain = permission?.domain ?? "Other";
      const item = {
        name: permissionKey,
        operation: permission?.operation ?? "UNKNOWN",
        description: permission?.description ?? "Permission details unavailable.",
        sensitivities: permission?.sensitivities ?? [],
      };
      if (
        query &&
        ![item.name, domain, item.operation, item.description].some((value) =>
          value.toLowerCase().includes(query),
        )
      ) {
        continue;
      }
      const current = grouped.get(domain) ?? [];
      current.push(item);
      grouped.set(domain, current);
    }

    return [...grouped.entries()]
      .sort(([firstDomain], [secondDomain]) => firstDomain.localeCompare(secondDomain))
      .map(([domain, items]) => [
        domain,
        [...items].sort((first, second) => first.name.localeCompare(second.name)),
      ] as const);
  }, [detailPermissionSearch, detailsRole, permissionsByName]);

  async function openDetails(role: ManagedRole) {
    setDetailsRole(role);
    setDetailPermissionSearch("");
    setDetailsLoading(true);
    setDetailUsers([]);
    setDetailHistory([]);
    try {
      const [users, history] = await Promise.all([
        rolesApi.listRoleUsers(scope, role.id),
        canViewAudit ? rolesApi.getRoleHistory(scope, role.id) : Promise.resolve([]),
      ]);
      setDetailUsers(users);
      setDetailHistory(history);
    } catch (loadError) {
      showError(loadError, "Role details could not be loaded.");
    } finally {
      setDetailsLoading(false);
    }
  }

  async function saveRole(values: {
    name: string;
    description: string;
    permissionKeys: string[];
  }) {
    setEditorSaving(true);
    setEditorError(null);
    try {
      if (editorRole) {
        await rolesApi.updateTenantRole(editorRole.id, {
          ...values,
          expectedVersion: editorRole.version,
        });
        showSuccess("Role updated successfully.");
      } else {
        await rolesApi.createTenantRole(values);
        showSuccess("Role created successfully.");
      }
      setEditorOpen(false);
      setEditorRole(null);
      await loadRoles();
    } catch (saveError) {
      setEditorError(getApiErrorMessage(saveError, "The role could not be saved."));
    } finally {
      setEditorSaving(false);
    }
  }

  async function saveRoleActiveState() {
    if (!roleActiveAction) return;
    if (activeReason === "OTHER" && !activeReasonText.trim()) {
      showError(new Error("Explain the selected reason."), "An explanation is required for Other.");
      return;
    }
    setActiveSaving(true);
    try {
      await rolesApi.setTenantRoleActive(roleActiveAction.role.id, {
        active: roleActiveAction.active,
        reason: activeReason,
        reasonText: activeReason === "OTHER" ? activeReasonText.trim() : activeReasonText.trim() || undefined,
      });
      showSuccess(roleActiveAction.active ? "Role activated." : "Role deactivated.");
      setRoleActiveAction(null);
      setActiveReasonText("");
      await loadRoles();
    } catch (saveError) {
      showError(saveError, "The role status could not be changed.");
    } finally {
      setActiveSaving(false);
    }
  }

  async function submitDecision() {
    if (!decision || !decisionReason.trim()) {
      showError(new Error("A decision reason is required."), "Enter a reason to continue.");
      return;
    }
    setDecisionSaving(true);
    try {
      if (decision.approve) {
        await rolesApi.approveRequest(scope, decision.request.requestKey, decisionReason.trim());
        showSuccess("Role assignment request approved.");
      } else {
        await rolesApi.rejectRequest(scope, decision.request.requestKey, decisionReason.trim());
        showSuccess("Role assignment request rejected.");
      }
      setDecision(null);
      setDecisionReason("");
      await loadRequests();
    } catch (decisionError) {
      showError(decisionError, "The request decision could not be saved.");
    } finally {
      setDecisionSaving(false);
    }
  }

  function canEditRole(role: ManagedRole) {
    return (
      !platformAdmin &&
      !role.systemRole &&
      hasPermission("ROLE_UPDATE") &&
      role.permissionKeys.every((permission) => hasPermission(permission))
    );
  }

  const canManageCustomRole = !platformAdmin;

  return (
    <Stack spacing={3}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={2}
        alignItems={{ sm: "center" }}
        justifyContent="space-between"
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <SectionHeader
            eyebrow={platformAdmin ? "Platform Administration" : "Company Administration"}
            title="Roles and Permissions"
            description={
              platformAdmin
                ? "Review platform role templates, permission grants, assignment coverage, and privileged access requests."
                : "Manage tenant role templates and custom roles without granting permissions beyond your own effective access."
            }
          />
        </Box>
        {canView && canCreate ? (
            <Button
              variant="contained"
              startIcon={<AddRoundedIcon />}
              onClick={() => {
                setEditorRole(null);
                setEditorError(null);
                setEditorOpen(true);
              }}
            >
              Create role
            </Button>
        ) : null}
      </Stack>

      {!canView ? (
        <Alert severity="warning">You do not have permission to view roles and permissions.</Alert>
      ) : null}
      {error ? <Alert severity="error">{error}</Alert> : null}

      {canView ? (
        <PageCard sx={{ p: 0, overflow: "hidden" }}>
          {loading ? (
            <LoadingState />
          ) : roles.length === 0 ? (
            <EmptyState
              title="No roles available"
              description="The role catalog is currently unavailable for this workspace."
            />
          ) : (
            <Paper sx={{ overflowX: "auto" }}>
              <Table aria-label="Roles and permissions">
                <TableHead>
                  <TableRow>
                    <TableCell>Role name</TableCell>
                    <TableCell>Description</TableCell>
                    <TableCell>Scope</TableCell>
                    <TableCell>Role type</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Permission count</TableCell>
                    <TableCell align="right">Assigned users</TableCell>
                    <TableCell>Available actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {roles.map((role) => (
                    <TableRow key={role.id} hover>
                      <TableCell>
                        <Stack spacing={0.25}>
                          <Typography sx={{ fontWeight: 700 }}>{role.name}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {role.roleKey}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell>{role.description}</TableCell>
                      <TableCell>{role.scope === "TENANT" ? "Company" : "Platform"}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.75} alignItems="center">
                          <Chip
                            size="small"
                            label={role.systemRole ? "System" : "Custom"}
                            color={role.systemRole ? "default" : "primary"}
                            variant={role.systemRole ? "outlined" : "filled"}
                          />
                          {role.systemRole ? (
                            <Typography variant="caption" color="text.secondary">
                              Protected
                            </Typography>
                          ) : null}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={role.active ? "Active" : "Inactive"}
                          color={role.active ? "success" : "default"}
                        />
                      </TableCell>
                      <TableCell align="right">{role.permissionKeys.length}</TableCell>
                      <TableCell align="right">{role.activeAssignmentCount}</TableCell>
                      <TableCell>
                        <Stack direction={{ xs: "column", sm: "row" }} spacing={0.5}>
                          <Button
                            size="small"
                            startIcon={<VisibilityRoundedIcon />}
                            onClick={() => void openDetails(role)}
                          >
                            Details
                          </Button>
                          {canManageCustomRole && canEditRole(role) ? (
                            <Button
                              size="small"
                              startIcon={<EditRoundedIcon />}
                              onClick={() => {
                                setEditorRole(role);
                                setEditorError(null);
                                setEditorOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                          ) : null}
                          {canManageCustomRole &&
                          !role.systemRole &&
                          role.active &&
                          hasPermission("ROLE_DEACTIVATE") ? (
                            <Button
                              size="small"
                              color="warning"
                              onClick={() => {
                                setActiveReason("ACCESS_CORRECTION");
                                setActiveReasonText("");
                                setRoleActiveAction({ role, active: false });
                              }}
                            >
                              Deactivate
                            </Button>
                          ) : null}
                          {canManageCustomRole &&
                          !role.systemRole &&
                          !role.active &&
                          hasPermission("ROLE_UPDATE") ? (
                            <Button
                              size="small"
                              onClick={() => {
                                setActiveReason("ACCESS_CORRECTION");
                                setActiveReasonText("");
                                setRoleActiveAction({ role, active: true });
                              }}
                            >
                              Activate
                            </Button>
                          ) : null}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Paper>
          )}
        </PageCard>
      ) : null}

      {canApprove ? (
        <PageCard>
          <Stack spacing={2}>
            <Typography variant="h2">Sensitive role assignment approvals</Typography>
            <Typography color="text.secondary">
              Approval requests require an independent reviewer. Requesters and targets cannot approve their own access.
            </Typography>
            {requestError ? <Alert severity="error">{requestError}</Alert> : null}
            {requests.length === 0 ? (
              <Typography color="text.secondary">There are no pending requests.</Typography>
            ) : (
              <Paper sx={{ overflowX: "auto" }}>
                <Table aria-label="Pending role assignment approvals">
                  <TableHead>
                    <TableRow>
                      <TableCell>Role</TableCell>
                      <TableCell>Target user</TableCell>
                      <TableCell>Requester</TableCell>
                      <TableCell>Action</TableCell>
                      <TableCell>Reason</TableCell>
                      <TableCell>Requested</TableCell>
                      <TableCell>Decision</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {requests.map((request) => {
                      const ownRequest =
                        request.requesterUserId === session?.identity.id ||
                        request.targetUserId === session?.identity.id;
                      return (
                        <TableRow key={request.requestKey}>
                          <TableCell>
                            {rolesById.get(request.roleId)?.name ?? `Role #${request.roleId}`}
                          </TableCell>
                          <TableCell>User #{request.targetUserId}</TableCell>
                          <TableCell>User #{request.requesterUserId}</TableCell>
                          <TableCell>{formatValue(request.action)}</TableCell>
                          <TableCell>
                            {formatValue(request.reason)}
                            {request.reasonText ? ` — ${request.reasonText}` : ""}
                          </TableCell>
                          <TableCell>
                            {new Date(request.requestedAt).toLocaleString()}
                          </TableCell>
                          <TableCell>
                            {ownRequest ? (
                              <Typography variant="caption" color="text.secondary">
                                Independent reviewer required
                              </Typography>
                            ) : (
                              <Stack direction={{ xs: "column", sm: "row" }} spacing={0.5}>
                                <Button
                                  size="small"
                                  onClick={() => {
                                    setDecision({ request, approve: true });
                                    setDecisionReason("");
                                  }}
                                >
                                  Approve
                                </Button>
                                <Button
                                  size="small"
                                  color="error"
                                  onClick={() => {
                                    setDecision({ request, approve: false });
                                    setDecisionReason("");
                                  }}
                                >
                                  Reject
                                </Button>
                              </Stack>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Paper>
            )}
          </Stack>
        </PageCard>
      ) : null}

      {canView ? (
        <PageCard>
          <Stack spacing={2}>
            <Typography variant="h2">Business permission catalog</Typography>
            <Typography color="text.secondary">
              Permissions describe individual operations. Sensitive financial, approval, administrative, and privacy grants are identified separately.
            </Typography>
            {[...new Set(permissions.map((permission) => permission.domain))].map((domain) => {
              const domainPermissions = permissions.filter(
                (permission) => permission.domain === domain,
              );
              return (
                <Accordion key={domain} disableGutters>
                  <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>
                    {domain} ({domainPermissions.length})
                  </AccordionSummary>
                  <AccordionDetails>
                    <Paper sx={{ overflowX: "auto" }}>
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell>Permission</TableCell>
                            <TableCell>Operation</TableCell>
                            <TableCell>Description</TableCell>
                            <TableCell>Sensitivity</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {domainPermissions.map((permission) => (
                            <TableRow key={permission.name}>
                              <TableCell>{permission.name}</TableCell>
                              <TableCell>{permission.operation}</TableCell>
                              <TableCell>{permission.description}</TableCell>
                              <TableCell>
                                {permission.sensitivities.length
                                  ? permission.sensitivities.join(", ")
                                  : "Standard"}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </Paper>
                  </AccordionDetails>
                </Accordion>
              );
            })}
          </Stack>
        </PageCard>
      ) : null}

      <RoleEditorDialog
        open={editorOpen}
        role={editorRole}
        permissions={permissions}
        canGrantPermission={(permission) => hasPermission(permission)}
        saving={editorSaving}
        error={editorError}
        onClose={() => {
          setEditorOpen(false);
          setEditorRole(null);
        }}
        onSave={(values) => void saveRole(values)}
      />

      <Dialog
        open={Boolean(detailsRole)}
        onClose={() => setDetailsRole(null)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>
          {detailsRole?.name ?? "Role details"}
          {detailsRole?.systemRole ? " · Protected system role" : ""}
        </DialogTitle>
        <DialogContent dividers>
          {detailsLoading ? (
            <LoadingState />
          ) : detailsRole ? (
            <Stack spacing={2.5}>
              <Typography color="text.secondary">{detailsRole.description}</Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap">
                <Chip label={detailsRole.scope === "TENANT" ? "Company scope" : "Platform scope"} />
                <Chip label={detailsRole.active ? "Active" : "Inactive"} />
                <Chip label={`${detailsRole.permissionKeys.length} permissions`} />
                <Chip label={`${detailsRole.activeAssignmentCount} assigned users`} />
              </Stack>
              <Box>
                <Typography variant="h3" sx={{ mb: 1 }}>Permissions</Typography>
                {detailsRole.permissionKeys.length ? (
                  <Stack spacing={1.5}>
                    <TextField
                      label="Search permissions"
                      value={detailPermissionSearch}
                      onChange={(event) => setDetailPermissionSearch(event.target.value)}
                      fullWidth
                    />
                    {detailPermissionGroups.length === 0 ? (
                      <Typography color="text.secondary">
                        No permissions match this search.
                      </Typography>
                    ) : (
                      detailPermissionGroups.map(([domain, domainPermissions]) => (
                        <Accordion key={domain} disableGutters>
                          <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>
                            <Stack
                              direction={{ xs: "column", sm: "row" }}
                              spacing={{ xs: 0.25, sm: 2 }}
                              alignItems={{ sm: "center" }}
                              sx={{ width: "100%" }}
                            >
                              <Typography sx={{ fontWeight: 700 }}>{domain}</Typography>
                              <Typography variant="caption" color="text.secondary">
                                {domainPermissions.length} permissions
                              </Typography>
                            </Stack>
                          </AccordionSummary>
                          <AccordionDetails>
                            <Stack spacing={1.25}>
                              {domainPermissions.map((permission) => (
                                <Box key={permission.name}>
                                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                    {permission.name} · {permission.operation}
                                  </Typography>
                                  <Typography variant="caption" color="text.secondary">
                                    {permission.description}
                                    {permission.sensitivities.length
                                      ? ` Sensitivity: ${permission.sensitivities.join(", ")}.`
                                      : ""}
                                  </Typography>
                                </Box>
                              ))}
                            </Stack>
                          </AccordionDetails>
                        </Accordion>
                      ))
                    )}
                  </Stack>
                ) : (
                  <Typography color="text.secondary">No permissions assigned.</Typography>
                )}
              </Box>
              <Box>
                <Typography variant="h3" sx={{ mb: 1 }}>Assigned users</Typography>
                {detailUsers.length ? (
                  <Stack spacing={0.75}>
                    {detailUsers.map((user) => (
                      <Typography key={user.userId} variant="body2">
                        {user.firstName} {user.lastName} · {user.email}
                      </Typography>
                    ))}
                  </Stack>
                ) : (
                  <Typography color="text.secondary">No active user assignments.</Typography>
                )}
              </Box>
              {canViewAudit ? (
                <Box>
                  <Typography variant="h3" sx={{ mb: 1 }}>Role history</Typography>
                  {detailHistory.length ? (
                    <Stack spacing={1}>
                      {detailHistory.map((event) => (
                        <Paper key={event.id} variant="outlined" sx={{ p: 1.5 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {formatValue(event.event)} · {new Date(event.occurredAt).toLocaleString()}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {event.reason ? formatValue(event.reason) : "No reason"}
                            {event.reasonText ? ` — ${event.reasonText}` : ""}
                            {event.changeSummary ? ` · ${event.changeSummary}` : ""}
                          </Typography>
                        </Paper>
                      ))}
                    </Stack>
                  ) : (
                    <Typography color="text.secondary">No role history is available.</Typography>
                  )}
                </Box>
              ) : null}
            </Stack>
          ) : null}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setDetailsRole(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(roleActiveAction)} onClose={() => !activeSaving && setRoleActiveAction(null)}>
        <DialogTitle>
          {roleActiveAction?.active ? "Activate role" : "Deactivate role"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1, minWidth: { sm: 420 } }}>
            <Typography color="text.secondary">
              {roleActiveAction?.role.name} will {roleActiveAction?.active ? "become assignable" : "stop granting active access"}.
            </Typography>
            <FormControl fullWidth>
              <InputLabel id="role-status-reason-label">Reason</InputLabel>
              <Select
                labelId="role-status-reason-label"
                label="Reason"
                value={activeReason}
                onChange={(event) => setActiveReason(event.target.value as RoleAssignmentReason)}
              >
                {assignmentReasons.map((reason) => (
                  <MenuItem key={reason.value} value={reason.value}>{reason.label}</MenuItem>
                ))}
              </Select>
            </FormControl>
            {activeReason === "OTHER" ? (
              <TextField
                label="Explain the reason"
                value={activeReasonText}
                onChange={(event) => setActiveReasonText(event.target.value)}
                inputProps={{ maxLength: 500 }}
                multiline
                minRows={2}
                required
              />
            ) : null}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRoleActiveAction(null)} disabled={activeSaving}>Cancel</Button>
          <Button onClick={() => void saveRoleActiveState()} variant="contained" disabled={activeSaving}>
            {activeSaving ? "Saving..." : "Confirm"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(decision)} onClose={() => !decisionSaving && setDecision(null)}>
        <DialogTitle>{decision?.approve ? "Approve request" : "Reject request"}</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            label="Decision reason"
            value={decisionReason}
            onChange={(event) => setDecisionReason(event.target.value)}
            inputProps={{ maxLength: 500 }}
            multiline
            minRows={2}
            required
            fullWidth
            sx={{ mt: 1, minWidth: { sm: 420 } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDecision(null)} disabled={decisionSaving}>Cancel</Button>
          <Button
            onClick={() => void submitDecision()}
            variant="contained"
            color={decision?.approve ? "primary" : "error"}
            disabled={decisionSaving}
          >
            {decisionSaving ? "Saving..." : decision?.approve ? "Approve" : "Reject"}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
