import { useCallback, useEffect, useMemo, useState } from "react";
import {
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
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { LoadingState } from "../../../shared/components/LoadingState";
import { getApiErrorMessage } from "../../../shared/api/client";
import { useToast } from "../../../shared/providers/ToastProvider";
import {
  rolesApi,
  type ManagedRole,
  type RoleAssignmentAudit,
  type RoleAssignmentReason,
  type RoleAssignmentRequest,
} from "../../roles/api/rolesApi";
import type { UserRecord, UserScope } from "../api/usersApi";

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

interface UserRoleAccessDialogProps {
  open: boolean;
  user: UserRecord | null;
  scope: UserScope;
  availableRoles: ManagedRole[];
  canViewRoles: boolean;
  canAssignRoles: boolean;
  canRevokeRoles: boolean;
  canViewAudit: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export function UserRoleAccessDialog({
  open,
  user,
  scope,
  availableRoles,
  canViewRoles,
  canAssignRoles,
  canRevokeRoles,
  canViewAudit,
  onClose,
  onChanged,
}: UserRoleAccessDialogProps) {
  const { showError, showSuccess } = useToast();
  const [loading, setLoading] = useState(false);
  const [assignedRoles, setAssignedRoles] = useState<ManagedRole[]>([]);
  const [effectivePermissions, setEffectivePermissions] = useState<string[]>([]);
  const [history, setHistory] = useState<RoleAssignmentAudit[]>([]);
  const [roleIds, setRoleIds] = useState<number[]>([]);
  const [reason, setReason] = useState<RoleAssignmentReason>("NEW_EMPLOYEE");
  const [reasonText, setReasonText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingRequests, setPendingRequests] = useState<RoleAssignmentRequest[]>([]);
  const [revokeRole, setRevokeRole] = useState<ManagedRole | null>(null);
  const [revokeReason, setRevokeReason] = useState<RoleAssignmentReason>("OFFBOARDING");
  const [revokeReasonText, setRevokeReasonText] = useState("");

  const roleVisibleInScope = useCallback(
    (role: ManagedRole) => scope === "platform" || role.scope === "TENANT",
    [scope],
  );

  const loadAccess = useCallback(async () => {
    if (!open || !user || !canViewRoles) {
      setAssignedRoles([]);
      setEffectivePermissions([]);
      setHistory([]);
      setPendingRequests([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [roleResponse, permissionResponse, historyResponse, requestResponse] = await Promise.all([
        rolesApi.listUserRoles(scope, user.id),
        rolesApi.getUserEffectivePermissions(scope, user.id),
        canViewAudit ? rolesApi.getUserHistory(scope, user.id) : Promise.resolve([]),
        rolesApi.getUserPendingRequests(scope, user.id),
      ]);
      setAssignedRoles(roleResponse.filter(roleVisibleInScope));
      setEffectivePermissions(permissionResponse.permissionKeys);
      setHistory(historyResponse);
      setPendingRequests(
        requestResponse.filter((request) => {
          const requestRole = availableRoles.find((role) => role.id === request.roleId);
          if (!requestRole) return true;
          return roleVisibleInScope(requestRole);
        }),
      );
    } catch (loadError) {
      setError(getApiErrorMessage(loadError, "User access details could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [availableRoles, canViewAudit, canViewRoles, open, roleVisibleInScope, scope, user]);

  useEffect(() => {
    void loadAccess();
  }, [loadAccess]);

  const assignableRoles = useMemo(() => {
    const assigned = new Set(assignedRoles.map((role) => role.id));
    const expectedScope = scope === "platform" ? "PLATFORM" : "TENANT";
    return availableRoles.filter(
      (role) =>
        roleVisibleInScope(role) &&
        role.scope === expectedScope &&
        role.active &&
        role.assignable &&
        !assigned.has(role.id),
    );
  }, [assignedRoles, availableRoles, roleVisibleInScope, scope]);

  function getReasonPayload() {
    if (reason === "OTHER" && !reasonText.trim()) {
      throw new Error("An explanation is required when the reason is Other.");
    }
    return {
      reason,
      reasonText: reasonText.trim() || undefined,
    };
  }

  async function assignSelectedRoles() {
    if (!user || !canAssignRoles || roleIds.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const results = await rolesApi.assignRoles(scope, user.id, {
        roleIds,
        ...getReasonPayload(),
      });
      const pending = results
        .filter((result) => result.approvalRequired && result.requestKey)
        .length;
      if (pending > 0) {
        showSuccess(
          pending === 1
            ? "Sensitive role request submitted for independent approval."
            : `${pending} sensitive role requests submitted for independent approval.`,
        );
      } else {
        showSuccess("Role assignment completed.");
      }
      setRoleIds([]);
      setReasonText("");
      await loadAccess();
      onChanged();
    } catch (assignError) {
      const message = getApiErrorMessage(assignError, "Roles could not be assigned.");
      setError(message);
      showError(assignError, "Roles could not be assigned.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmRevoke() {
    if (!user || !revokeRole || !canRevokeRoles) return;
    if (revokeReason === "OTHER" && !revokeReasonText.trim()) {
      showError(new Error("Explain the selected reason."), "An explanation is required for Other.");
      return;
    }
    setSaving(true);
    try {
      const reasonPayload = {
        reason: revokeReason,
        reasonText:
          revokeReason === "OTHER"
            ? revokeReasonText.trim()
            : revokeReasonText.trim() || undefined,
      };
      await rolesApi.revokeRole(scope, revokeRole.id, user.id, reasonPayload);
      showSuccess(`${revokeRole.name} was revoked.`);
      setRevokeRole(null);
      setRevokeReason("OFFBOARDING");
      setRevokeReasonText("");
      await loadAccess();
      onChanged();
    } catch (revokeError) {
      showError(revokeError, "The role could not be revoked.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="lg">
        <DialogTitle>
          User access{user ? ` · ${user.firstName} ${user.lastName}` : ""}
        </DialogTitle>
        <DialogContent dividers>
          {!canViewRoles ? (
            <Alert severity="warning">You do not have permission to view this user’s role assignments.</Alert>
          ) : loading ? (
            <LoadingState />
          ) : (
            <Stack spacing={2.5}>
              {error ? <Alert severity="error">{error}</Alert> : null}
              {pendingRequests.length ? (
                <Box>
                  <Typography variant="h3" sx={{ mb: 1 }}>Pending approval status</Typography>
                  <Stack spacing={0.75}>
                    {pendingRequests.map((request) => (
                      <Alert severity="info" key={request.requestKey}>
                        {formatValue(request.status)} ·{" "}
                        {availableRoles.find((role) => role.id === request.roleId)?.name ??
                          `Role #${request.roleId}`}{" "}
                        {formatValue(request.action).toLowerCase()} requested{" "}
                        {new Date(request.requestedAt).toLocaleString()}
                      </Alert>
                    ))}
                  </Stack>
                </Box>
              ) : null}

              {canAssignRoles ? (
                <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 } }}>
                  <Stack spacing={2}>
                    <Typography variant="h3">Assign roles</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Only active roles in this user’s {scope === "platform" ? "platform" : "company"} scope are available.
                      Sensitive grants appear as pending until an independent reviewer decides.
                    </Typography>
                    <FormControl fullWidth>
                      <InputLabel id="user-role-assignment-label">Available roles</InputLabel>
                      <Select
                        labelId="user-role-assignment-label"
                        label="Available roles"
                        multiple
                        value={roleIds}
                        onChange={(event) => {
                          const value = event.target.value;
                          setRoleIds(typeof value === "string" ? value.split(",").map(Number) : value);
                        }}
                        renderValue={(selected) =>
                          selected
                            .map((id) => availableRoles.find((role) => role.id === id)?.name ?? `Role #${id}`)
                            .join(", ")
                        }
                      >
                        {assignableRoles.map((role) => (
                          <MenuItem key={role.id} value={role.id}>
                            {role.name} {role.systemRole ? "· System" : "· Custom"}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    {assignableRoles.length === 0 ? (
                      <Typography variant="caption" color="text.secondary">
                        There are no additional assignable roles in this scope.
                      </Typography>
                    ) : null}
                    <FormControl fullWidth>
                      <InputLabel id="user-role-assignment-reason-label">Assignment reason</InputLabel>
                      <Select
                        labelId="user-role-assignment-reason-label"
                        label="Assignment reason"
                        value={reason}
                        onChange={(event) => setReason(event.target.value as RoleAssignmentReason)}
                      >
                        {assignmentReasons.map((item) => (
                          <MenuItem key={item.value} value={item.value}>{item.label}</MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    {reason === "OTHER" ? (
                      <TextField
                        label="Explain the reason"
                        value={reasonText}
                        onChange={(event) => setReasonText(event.target.value)}
                        inputProps={{ maxLength: 500 }}
                        required
                        multiline
                        minRows={2}
                      />
                    ) : null}
                    <Box>
                      <Button
                        variant="contained"
                        onClick={() => void assignSelectedRoles()}
                        disabled={saving || roleIds.length === 0}
                      >
                        {saving ? "Saving..." : "Assign selected roles"}
                      </Button>
                    </Box>
                  </Stack>
                </Paper>
              ) : null}

              <Box>
                <Typography variant="h3" sx={{ mb: 1 }}>Assigned roles</Typography>
                {assignedRoles.length === 0 ? (
                  <Typography color="text.secondary">No active database-backed role assignments.</Typography>
                ) : (
                  <Stack spacing={1}>
                    {assignedRoles.map((role) => (
                      <Paper
                        key={role.id}
                        variant="outlined"
                        sx={{
                          p: 1.5,
                          display: "flex",
                          alignItems: { xs: "flex-start", sm: "center" },
                          justifyContent: "space-between",
                          gap: 1.5,
                          flexDirection: { xs: "column", sm: "row" },
                        }}
                      >
                        <Stack spacing={0.5}>
                          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                            <Typography sx={{ fontWeight: 700 }}>{role.name}</Typography>
                            <Chip size="small" label={role.systemRole ? "System" : "Custom"} />
                            <Chip
                              size="small"
                              label={role.active ? "Active" : "Inactive"}
                              color={role.active ? "success" : "default"}
                            />
                          </Stack>
                          <Typography variant="caption" color="text.secondary">
                            {role.permissionKeys.length} permissions · {role.scope === "PLATFORM" ? "Platform" : "Company"} scope
                          </Typography>
                        </Stack>
                        {canRevokeRoles ? (
                          <Button
                            color="error"
                            onClick={() => {
                              setRevokeRole(role);
                              setRevokeReason("OFFBOARDING");
                              setRevokeReasonText("");
                            }}
                            disabled={saving}
                          >
                            Revoke
                          </Button>
                        ) : null}
                      </Paper>
                    ))}
                  </Stack>
                )}
              </Box>

              <Box>
                <Typography variant="h3" sx={{ mb: 1 }}>Effective permissions</Typography>
                {effectivePermissions.length ? (
                  <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
                    {effectivePermissions.map((permission) => (
                      <Chip key={permission} size="small" variant="outlined" label={permission} />
                    ))}
                  </Stack>
                ) : (
                  <Typography color="text.secondary">No effective permissions.</Typography>
                )}
              </Box>

              {canViewAudit ? (
                <Box>
                  <Typography variant="h3" sx={{ mb: 1 }}>Role assignment history</Typography>
                  {history.length ? (
                    <Paper sx={{ overflowX: "auto" }}>
                      <Table size="small" aria-label="Role assignment history">
                        <TableHead>
                          <TableRow>
                            <TableCell>Time</TableCell>
                            <TableCell>Role</TableCell>
                            <TableCell>Event</TableCell>
                            <TableCell>Reason</TableCell>
                            <TableCell>Summary</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {history.map((event) => (
                            <TableRow key={event.id}>
                              <TableCell>{new Date(event.occurredAt).toLocaleString()}</TableCell>
                              <TableCell>{event.roleName}</TableCell>
                              <TableCell>{formatValue(event.event)}</TableCell>
                              <TableCell>
                                {event.reason ? formatValue(event.reason) : "—"}
                                {event.reasonText ? ` · ${event.reasonText}` : ""}
                              </TableCell>
                              <TableCell>{event.changeSummary ?? "—"}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </Paper>
                  ) : (
                    <Typography color="text.secondary">No role assignment history is available.</Typography>
                  )}
                </Box>
              ) : null}
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} disabled={saving}>Close</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(revokeRole)}
        title="Revoke role assignment"
        description={`Revoke ${revokeRole?.name ?? "this role"} from ${user?.firstName ?? "this user"} ${user?.lastName ?? ""}?`}
        confirmLabel="Revoke role"
        loading={saving}
        onCancel={() => setRevokeRole(null)}
        onConfirm={() => void confirmRevoke()}
      >
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            The revoke reason is required and will be recorded in the role assignment audit history.
          </Typography>
          <FormControl fullWidth>
            <InputLabel id="user-role-revoke-reason-label">Revoke reason</InputLabel>
            <Select
              labelId="user-role-revoke-reason-label"
              label="Revoke reason"
              value={revokeReason}
              onChange={(event) => setRevokeReason(event.target.value as RoleAssignmentReason)}
            >
              {assignmentReasons.map((item) => (
                <MenuItem key={item.value} value={item.value}>{item.label}</MenuItem>
              ))}
            </Select>
          </FormControl>
          {revokeReason === "OTHER" ? (
            <TextField
              label="Explain the revoke reason"
              value={revokeReasonText}
              onChange={(event) => setRevokeReasonText(event.target.value)}
              inputProps={{ maxLength: 500 }}
              multiline
              minRows={2}
              required
              fullWidth
            />
          ) : null}
        </Stack>
      </ConfirmDialog>
    </>
  );
}
