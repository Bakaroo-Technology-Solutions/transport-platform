import AddRoundedIcon from "@mui/icons-material/AddRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle,
  MenuItem, Stack, Table, TableBody, TableCell, TableHead, TablePagination,
  TableRow, TextField, Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import type { OrganizationResponse, OrganizationUpsertRequest } from "../../../shared/api/generated/contracts";
import { AdminFilterBar } from "../../../shared/components/AdminFilterBar";
import { BusinessErrorState } from "../../../shared/components/BusinessErrorState";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { DataTableShell } from "../../../shared/components/DataTableShell";
import { SectionHeader } from "../../../shared/components/SectionHeader";
import { StatusChip } from "../../../shared/components/StatusChip";
import { normalizeBusinessError } from "../../../shared/api/businessError";
import { useToast } from "../../../shared/providers/ToastProvider";
import { organizationsApi } from "../api/organizationsApi";
import { OrganizationContactsDialog } from "../components/OrganizationContactsDialog";

const organizationTypes = ["SCHOOL", "CLINIC", "HOSPITAL", "DIALYSIS_CENTER", "ADULT_DAY_CARE_CENTER", "CHURCH", "EMPLOYER", "COMMUNITY_ORGANIZATION", "OTHER"] as const;
const statuses = ["PENDING", "ACTIVE", "SUSPENDED", "INACTIVE"] as const;
const blankForm: OrganizationUpsertRequest = { organizationType: "OTHER", name: "" };

export function OrganizationManagementPage() {
  const { showError, showSuccess } = useToast();
  const [items, setItems] = useState<OrganizationResponse[]>([]);
  const requestId = useRef(0);
  const [total, setTotal] = useState(0);
  const [keyword, setKeyword] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [organizationType, setOrganizationType] = useState("");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ReturnType<typeof normalizeBusinessError> | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [contactOrganization, setContactOrganization] = useState<OrganizationResponse | null>(null);
  const [editing, setEditing] = useState<OrganizationResponse | null>(null);
  const [form, setForm] = useState<OrganizationUpsertRequest>(blankForm);
  const [saving, setSaving] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ item: OrganizationResponse; action: "activate" | "suspend" | "deactivate" } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  async function load() {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const response = await organizationsApi.search({ keyword: search, status, organizationType, page, size: 10 });
      if (currentRequest !== requestId.current) return;
      setItems(response.items);
      setTotal(response.totalElements);
    } catch (caught) {
      if (currentRequest === requestId.current) setError(normalizeBusinessError(caught, "Organizations could not be loaded."));
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    const debounce = window.setTimeout(() => { setSearch(keyword); setPage(0); }, 250);
    return () => window.clearTimeout(debounce);
  }, [keyword]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 250);
    return () => { window.clearTimeout(timer); requestId.current += 1; };
  }, [search, status, organizationType, page]);

  function startCreate() {
    setEditing(null);
    setForm({ ...blankForm });
    setEditorOpen(true);
  }

  function startEdit(item: OrganizationResponse) {
    setEditing(item);
    setForm({
      organizationType: item.organizationType ?? "OTHER",
      name: item.name ?? "",
      legalName: item.legalName ?? undefined,
      addressLine1: item.addressLine1 ?? undefined,
      addressLine2: item.addressLine2 ?? undefined,
      city: item.city ?? undefined,
      state: item.state ?? undefined,
      zipCode: item.zipCode ?? undefined,
      country: item.country ?? undefined,
      billingAddressLine1: item.billingAddressLine1 ?? undefined,
      billingAddressLine2: item.billingAddressLine2 ?? undefined,
      billingCity: item.billingCity ?? undefined,
      billingState: item.billingState ?? undefined,
      billingZipCode: item.billingZipCode ?? undefined,
      billingCountry: item.billingCountry ?? undefined,
      primaryPhone: item.primaryPhone ?? undefined,
      primaryEmail: item.primaryEmail ?? undefined,
      website: item.website ?? undefined,
      notes: item.notes ?? undefined,
    });
    setEditorOpen(true);
  }

  async function save() {
    const name = form.name.trim();
    if (!name) return;
    if (form.primaryEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.primaryEmail.trim())) {
      showError(new Error("Enter a valid email address."), "Enter a valid email address.");
      return;
    }
    if (form.website && !/^https?:\/\//i.test(form.website.trim())) {
      showError(new Error("Website must start with http:// or https://."), "Website must start with http:// or https://.");
      return;
    }
    const payload = { ...form, name };
    setSaving(true);
    try {
      const saved = editing?.id
        ? await organizationsApi.update(editing.id, payload)
        : await organizationsApi.create(payload);
      showSuccess(editing ? "Organization updated." : "Organization created.");
      setEditorOpen(false);
      setItems(current => editing ? current.map(item => item.id === saved.id ? saved : item) : [saved, ...current].slice(0, 10));
      if (!editing) setTotal(value => value + 1);
      void load();
    } catch (caught) {
      showError(caught, "Organization could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function runAction() {
    if (!pendingAction?.item.id) return;
    setActionLoading(true);
    try {
      const { item, action } = pendingAction;
      const updated = await organizationsApi[action](item.id!);
      setItems(current => current.map(row => row.id === updated.id ? updated : row));
      showSuccess(`Organization ${action === "deactivate" ? "deactivated" : action === "suspend" ? "suspended" : "activated"}.`);
      setPendingAction(null);
      void load();
    } catch (caught) {
      showError(caught, "Organization status could not be changed.");
    } finally {
      setActionLoading(false);
    }
  }

  const field = (name: keyof OrganizationUpsertRequest, label: string, required = false) => (
    <TextField
      label={label}
      required={required}
      value={form[name] ?? ""}
      onChange={event => setForm(current => ({ ...current, [name]: event.target.value }))}
      fullWidth
    />
  );

  return (
    <Stack spacing={2}>
      <SectionHeader title="Organizations" description="Manage service partners and their transportation relationships.">
        <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={startCreate}>Add organization</Button>
      </SectionHeader>
      <AdminFilterBar stackProps={{ direction: "row", flexWrap: "wrap" }}>
        <TextField label="Search organizations" value={keyword} onChange={event => { setKeyword(event.target.value); setPage(0); }} InputProps={{ startAdornment: <SearchRoundedIcon fontSize="small" sx={{ mr: 1, color: "text.secondary" }} /> }} />
        <TextField select label="Status" value={status} onChange={event => { setStatus(event.target.value); setPage(0); }}>
          <MenuItem value="">All statuses</MenuItem>{statuses.map(value => <MenuItem key={value} value={value}>{value.replaceAll("_", " ")}</MenuItem>)}
        </TextField>
        <TextField select label="Organization type" value={organizationType} onChange={event => { setOrganizationType(event.target.value); setPage(0); }}>
          <MenuItem value="">All types</MenuItem>{organizationTypes.map(value => <MenuItem key={value} value={value}>{value.replaceAll("_", " ")}</MenuItem>)}
        </TextField>
        <Button variant="outlined" onClick={() => { setKeyword(""); setSearch(""); setStatus(""); setOrganizationType(""); setPage(0); }}>Clear filters</Button>
      </AdminFilterBar>
      {error ? <BusinessErrorState error={error} onRetry={() => void load()} /> : null}
      <DataTableShell loading={loading} empty={!error && items.length === 0} emptyTitle="No organizations found" emptyDescription="Create an organization or adjust the filters.">
        <Table size="small" aria-label="Organizations">
          <TableHead><TableRow><TableCell>Organization</TableCell><TableCell>Type</TableCell><TableCell>Primary contact</TableCell><TableCell>Location</TableCell><TableCell>Riders · contracts</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
          <TableBody>{items.map(item => <TableRow key={item.id} hover>
            <TableCell><Stack><Typography fontWeight={700}>{item.name}</Typography><Typography variant="caption" color="text.secondary">{item.organizationCode || "No code"}</Typography></Stack></TableCell>
            <TableCell>{(item.organizationType ?? "OTHER").replaceAll("_", " ")}</TableCell>
            <TableCell>{item.primaryContact ? <Stack><Typography variant="body2">{[item.primaryContact.firstName, item.primaryContact.lastName].filter(Boolean).join(" ") || "Primary contact"}</Typography><Typography variant="caption" color="text.secondary">{item.primaryContact.email || item.primaryContact.phone || "—"}</Typography></Stack> : "—"}</TableCell>
            <TableCell>{[item.city, item.state].filter(Boolean).join(", ") || "—"}</TableCell>
            <TableCell>{item.linkedRiderCount ?? 0} riders · {item.activeContractCount ?? 0} active contracts</TableCell>
            <TableCell><StatusChip value={item.status ?? "PENDING"} /></TableCell>
            <TableCell align="right"><Stack direction="row" spacing={.5} justifyContent="flex-end"><Button size="small" onClick={() => setContactOrganization(item)}>Contacts</Button><Button size="small" onClick={() => startEdit(item)}>Edit</Button>{item.status === "ACTIVE" || item.status === "PENDING" ? <Button size="small" color="warning" onClick={() => setPendingAction({ item, action: "suspend" })}>Suspend</Button> : null}{item.status !== "ACTIVE" ? <Button size="small" onClick={() => setPendingAction({ item, action: "activate" })}>Activate</Button> : null}<Button size="small" color="error" disabled={item.status === "INACTIVE"} onClick={() => setPendingAction({ item, action: "deactivate" })}>Deactivate</Button></Stack></TableCell>
          </TableRow>)}</TableBody>
        </Table>
        <TablePagination component="div" count={total} page={page} rowsPerPage={10} rowsPerPageOptions={[10]} onPageChange={(_, next) => setPage(next)} />
      </DataTableShell>

      <Dialog open={editorOpen} onClose={saving ? undefined : () => setEditorOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>{editing ? "Edit organization" : "Add organization"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0,1fr))" } }}>
              <TextField select label="Organization type" required value={form.organizationType} onChange={event => setForm(current => ({ ...current, organizationType: event.target.value as OrganizationUpsertRequest["organizationType"] }))}>{organizationTypes.map(value => <MenuItem key={value} value={value}>{value.replaceAll("_", " ")}</MenuItem>)}</TextField>
              {field("name", "Name", true)}{field("legalName", "Legal name")}
              {field("primaryPhone", "Primary phone")}{field("primaryEmail", "Primary email")}
              {field("addressLine1", "Street address")}{field("addressLine2", "Address line 2")}
              {field("city", "City")}{field("state", "State / province")}{field("zipCode", "ZIP / postal code")}{field("country", "Country")}
            </Box>
            <TextField label="Notes" value={form.notes ?? ""} onChange={event => setForm(current => ({ ...current, notes: event.target.value }))} multiline minRows={2} />
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setEditorOpen(false)} disabled={saving}>Cancel</Button><Button variant="contained" onClick={() => void save()} disabled={saving || !form.name.trim()}>{saving ? "Saving…" : editing ? "Save changes" : "Create organization"}</Button></DialogActions>
      </Dialog>
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={`${pendingAction?.action === "deactivate" ? "Deactivate" : pendingAction?.action === "suspend" ? "Suspend" : "Activate"} organization?`}
        description={pendingAction?.action === "deactivate" ? "This organization will no longer be available for new operations." : "This changes the organization status for future operations."}
        confirmLabel={pendingAction?.action === "deactivate" ? "Deactivate" : pendingAction?.action === "suspend" ? "Suspend" : "Activate"}
        loading={actionLoading}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => void runAction()}
      />
      <OrganizationContactsDialog organization={contactOrganization} open={Boolean(contactOrganization)} onClose={() => setContactOrganization(null)} />
    </Stack>
  );
}
