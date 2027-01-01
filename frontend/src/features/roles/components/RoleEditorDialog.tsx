import { useEffect, useMemo, useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import type { ManagedRole, PermissionCatalogItem } from "../api/rolesApi";

interface RoleEditorDialogProps {
  open: boolean;
  role: ManagedRole | null;
  permissions: PermissionCatalogItem[];
  canGrantPermission: (permission: string) => boolean;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (values: {
    name: string;
    description: string;
    permissionKeys: string[];
  }) => void;
}

export function RoleEditorDialog({
  open,
  role,
  permissions,
  canGrantPermission,
  saving,
  error,
  onClose,
  onSave,
}: RoleEditorDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(role?.name ?? "");
    setDescription(role?.description ?? "");
    setSearch("");
    setSelected(new Set(role?.permissionKeys ?? []));
    setValidationError(null);
  }, [open, role]);

  const groups = useMemo(() => {
    const query = search.trim().toLowerCase();
    const grouped = new Map<string, PermissionCatalogItem[]>();
    for (const permission of permissions) {
      if (!canGrantPermission(permission.name)) continue;
      if (
        query &&
        ![
          permission.name,
          permission.domain,
          permission.operation,
          permission.description,
        ].some((value) => value.toLowerCase().includes(query))
      ) {
        continue;
      }
      const current = grouped.get(permission.domain) ?? [];
      current.push(permission);
      grouped.set(permission.domain, current);
    }
    return [...grouped.entries()];
  }, [canGrantPermission, permissions, search]);

  function togglePermission(permissionKey: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(permissionKey)) next.delete(permissionKey);
      else next.add(permissionKey);
      return next;
    });
  }

  function toggleGroup(groupPermissions: PermissionCatalogItem[]) {
    const keys = groupPermissions.map((permission) => permission.name);
    const allSelected = keys.every((key) => selected.has(key));
    setSelected((current) => {
      const next = new Set(current);
      for (const key of keys) {
        if (allSelected) next.delete(key);
        else next.add(key);
      }
      return next;
    });
  }

  function submit() {
    const normalizedName = name.trim();
    const normalizedDescription = description.trim();
    if (!normalizedName || !normalizedDescription) {
      setValidationError("Role name and description are required.");
      return;
    }
    if (selected.size === 0) {
      setValidationError("Select at least one permission you are authorized to grant.");
      return;
    }
    setValidationError(null);
    onSave({
      name: normalizedName,
      description: normalizedDescription,
      permissionKeys: [...selected].sort(),
    });
  }

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>{role ? "Edit custom role" : "Create custom role"}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5}>
          {validationError ? <Alert severity="error">{validationError}</Alert> : null}
          {error ? <Alert severity="error">{error}</Alert> : null}
          <TextField
            label="Role name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            inputProps={{ maxLength: 120 }}
            fullWidth
          />
          <TextField
            label="Description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            inputProps={{ maxLength: 500 }}
            multiline
            minRows={2}
            fullWidth
          />
          <TextField
            label="Search permissions"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            fullWidth
          />
          <Typography variant="subtitle1">
            Permissions ({selected.size} selected)
          </Typography>
          {groups.length === 0 ? (
            <Typography color="text.secondary">
              No permissions you can grant match this search.
            </Typography>
          ) : (
            groups.map(([domain, groupPermissions]) => {
              const allSelected = groupPermissions.every((permission) =>
                selected.has(permission.name),
              );
              return (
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
                        {groupPermissions.filter((permission) =>
                          selected.has(permission.name),
                        ).length}{" "}
                        of {groupPermissions.length} selected
                      </Typography>
                    </Stack>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Stack spacing={1.25}>
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={allSelected}
                            indeterminate={
                              !allSelected &&
                              groupPermissions.some((permission) =>
                                selected.has(permission.name),
                              )
                            }
                            onChange={() => toggleGroup(groupPermissions)}
                            inputProps={{
                              "aria-label": `Select all ${domain} permissions`,
                            }}
                          />
                        }
                        label="Select all authorized permissions in this domain"
                      />
                      {groupPermissions.map((permission) => (
                        <Box
                          key={permission.name}
                          sx={{
                            display: "grid",
                            gridTemplateColumns: "auto minmax(0, 1fr)",
                            columnGap: 1,
                          }}
                        >
                          <Checkbox
                            checked={selected.has(permission.name)}
                            onChange={() => togglePermission(permission.name)}
                            inputProps={{
                              "aria-label": permission.name,
                            }}
                          />
                          <Box sx={{ pt: 0.75, minWidth: 0 }}>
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
                        </Box>
                      ))}
                    </Stack>
                  </AccordionDetails>
                </Accordion>
              );
            })
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={saving}>
          Cancel
        </Button>
        <Button onClick={submit} variant="contained" disabled={saving}>
          {saving ? "Saving..." : role ? "Save changes" : "Create role"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
