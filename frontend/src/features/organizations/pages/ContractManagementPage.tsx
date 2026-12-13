import AddRoundedIcon from "@mui/icons-material/AddRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TablePagination, TableRow, TextField, Typography } from "@mui/material";
import { Autocomplete } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import type { ContractResponse, ContractUpsertRequest, OrganizationResponse } from "../../../shared/api/generated/contracts";
import { AdminFilterBar } from "../../../shared/components/AdminFilterBar";
import { BusinessErrorState } from "../../../shared/components/BusinessErrorState";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { DataTableShell } from "../../../shared/components/DataTableShell";
import { SectionHeader } from "../../../shared/components/SectionHeader";
import { StatusChip } from "../../../shared/components/StatusChip";
import { normalizeBusinessError } from "../../../shared/api/businessError";
import { useToast } from "../../../shared/providers/ToastProvider";
import { contractsApi } from "../api/contractsApi";
import { organizationsApi } from "../api/organizationsApi";

const contractTypes = ["SCHOOL_ROUTE", "NEMT_SERVICE", "PRIVATE_ORGANIZATION", "EMPLOYER_COMMUTER", "AD_HOC", "OTHER"] as const;
const billingModels = ["PER_RIDE", "ROUTE_BASED", "HOURLY", "MONTHLY_CAPITATED", "FLAT_RATE", "OTHER"] as const;
const serviceTypes = ["GENERAL_TRANSPORT", "SCHOOL_TRANSPORT", "NEMT", "DIALYSIS", "EMPLOYER_COMMUTER", "ADA_PARATRANSIT", "SHUTTLE", "OTHER"] as const;
const statuses = ["DRAFT", "ACTIVE", "SUSPENDED", "EXPIRED", "TERMINATED", "INACTIVE"] as const;
const blank: ContractUpsertRequest = { organizationId: 0, contractType: "OTHER", contractName: "" };

export function ContractManagementPage() {
  const { showError, showSuccess } = useToast();
  const [items, setItems] = useState<ContractResponse[]>([]);
  const [total, setTotal] = useState(0);
  const [keyword, setKeyword] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [contractType, setContractType] = useState("");
  const [billingModel, setBillingModel] = useState("");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ReturnType<typeof normalizeBusinessError> | null>(null);
  const requestId = useRef(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ContractResponse | null>(null);
  const [form, setForm] = useState<ContractUpsertRequest>(blank);
  const [saving, setSaving] = useState(false);
  const [orgSearch, setOrgSearch] = useState("");
  const [orgOptions, setOrgOptions] = useState<OrganizationResponse[]>([]);
  const [pendingAction, setPendingAction] = useState<{ item: ContractResponse; action: "activate" | "suspend" | "terminate" | "deactivate" } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  async function load() {
    const current = ++requestId.current;
    setLoading(true); setError(null);
    try {
      const result = await contractsApi.search({ keyword: search, status, contractType, billingModel, page, size: 10 });
      if (current !== requestId.current) return;
      setItems(result.items); setTotal(result.totalElements);
    } catch (caught) {
      if (current === requestId.current) setError(normalizeBusinessError(caught, "Contracts could not be loaded."));
    } finally { if (current === requestId.current) setLoading(false); }
  }

  useEffect(() => { const timer = window.setTimeout(() => { setSearch(keyword); setPage(0); }, 250); return () => window.clearTimeout(timer); }, [keyword]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 200); return () => { window.clearTimeout(timer); requestId.current++; }; }, [search, status, contractType, billingModel, page]);
  useEffect(() => {
    if (!editorOpen) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void organizationsApi.search({ keyword: orgSearch, status: editing ? "" : "ACTIVE", organizationType: "", page: 0, size: 20 })
        .then(result => { if (active) setOrgOptions(current => {
          const selected = current.find(item => item.id === form.organizationId);
          return selected && !result.items.some(item => item.id === selected.id) ? [selected, ...result.items] : result.items;
        }); })
        .catch(() => { if (active) setOrgOptions([]); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [editorOpen, orgSearch, form.organizationId, editing?.id]);

  function create() { setEditing(null); setForm({ ...blank }); setOrgSearch(""); setEditorOpen(true); }
  function edit(item: ContractResponse) {
    setEditing(item);
    setForm({ organizationId: item.organizationId ?? 0, contractType: item.contractType ?? "OTHER", contractName: item.contractName ?? "", description: item.description ?? undefined, startDate: item.startDate ?? undefined, endDate: item.endDate ?? undefined, renewalDate: item.renewalDate ?? undefined, serviceTypesCovered: item.serviceTypesCovered, billingModel: item.billingModel, rateNotes: item.rateNotes ?? undefined, invoiceFrequency: item.invoiceFrequency, serviceWindowNotes: item.serviceWindowNotes ?? undefined, termsAndConditionsSummary: item.termsAndConditionsSummary ?? undefined, notes: item.notes ?? undefined });
    setOrgSearch(item.organizationName ?? ""); setEditorOpen(true);
  }

  async function save() {
    if (!form.organizationId || !form.contractName.trim()) return;
    if ((form.startDate && form.endDate && form.endDate < form.startDate)
      || (form.renewalDate && form.startDate && form.renewalDate < form.startDate)
      || (form.renewalDate && form.endDate && form.renewalDate > form.endDate)) {
      showError(new Error("Check the contract dates."), "Renewal date must fall within the contract term, and end date must not precede start date.");
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, contractName: form.contractName.trim() };
      const saved = editing?.id ? await contractsApi.update(editing.id, payload) : await contractsApi.create(payload);
      showSuccess(editing ? "Contract updated." : "Contract created.");
      setEditorOpen(false); void load();
      setItems(current => editing ? current.map(item => item.id === saved.id ? saved : item) : current);
    } catch (caught) { showError(caught, "Contract could not be saved."); }
    finally { setSaving(false); }
  }

  async function runAction() {
    if (!pendingAction?.item.id) return;
    setActionLoading(true);
    try {
      const updated = await contractsApi[pendingAction.action](pendingAction.item.id);
      setItems(current => current.map(item => item.id === updated.id ? updated : item));
      showSuccess(`Contract ${pendingAction.action === "terminate" ? "terminated" : pendingAction.action === "deactivate" ? "deactivated" : pendingAction.action === "suspend" ? "suspended" : "activated"}.`);
      setPendingAction(null); void load();
    } catch (caught) { showError(caught, "Contract status could not be changed."); }
    finally { setActionLoading(false); }
  }

  const textField = (key: "contractName" | "description" | "rateNotes" | "serviceWindowNotes" | "termsAndConditionsSummary" | "notes", label: string) => <TextField label={label} value={form[key] ?? ""} onChange={event => setForm(current => ({ ...current, [key]: event.target.value }))} />;
  const label = (value: string) => value.replaceAll("_", " ");
  const selectedOrganization = orgOptions.find(item => item.id === form.organizationId) ?? null;

  return <Stack spacing={2}>
    <SectionHeader title="Contracts" description="Manage partner agreements, covered services and billing terms."><Button variant="contained" startIcon={<AddRoundedIcon />} onClick={create}>Add contract</Button></SectionHeader>
    <AdminFilterBar stackProps={{ direction: "row", flexWrap: "wrap" }}>
      <TextField label="Search contracts" value={keyword} onChange={event => setKeyword(event.target.value)} InputProps={{ startAdornment: <SearchRoundedIcon fontSize="small" sx={{ mr: 1, color: "text.secondary" }} /> }} />
      <TextField select label="Status" value={status} onChange={event => { setStatus(event.target.value); setPage(0); }}><MenuItem value="">All statuses</MenuItem>{statuses.map(value => <MenuItem key={value} value={value}>{label(value)}</MenuItem>)}</TextField>
      <TextField select label="Contract type" value={contractType} onChange={event => { setContractType(event.target.value); setPage(0); }}><MenuItem value="">All types</MenuItem>{contractTypes.map(value => <MenuItem key={value} value={value}>{label(value)}</MenuItem>)}</TextField>
      <TextField select label="Billing model" value={billingModel} onChange={event => { setBillingModel(event.target.value); setPage(0); }}><MenuItem value="">All models</MenuItem>{billingModels.map(value => <MenuItem key={value} value={value}>{label(value)}</MenuItem>)}</TextField>
    </AdminFilterBar>
    {error ? <BusinessErrorState error={error} onRetry={() => void load()} /> : null}
    <DataTableShell loading={loading} empty={!error && items.length === 0} emptyTitle="No contracts found" emptyDescription="Add a contract or adjust the filters.">
      <Table size="small" aria-label="Contracts"><TableHead><TableRow><TableCell>Contract</TableCell><TableCell>Organization</TableCell><TableCell>Type · billing</TableCell><TableCell>Term</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
        <TableBody>{items.map(item => { const currentStatus = item.status ?? "DRAFT"; return <TableRow key={item.id}><TableCell><Stack><Typography fontWeight={700}>{item.contractName}</Typography><Typography variant="caption" color="text.secondary">{item.contractCode || "No code"}</Typography></Stack></TableCell><TableCell>{item.organizationName || item.organizationCode || "—"}</TableCell><TableCell>{label(item.contractType ?? "OTHER")} · {label(item.billingModel ?? "OTHER")}</TableCell><TableCell>{item.startDate || "—"}{item.endDate ? ` – ${item.endDate}` : " · No end date"}</TableCell><TableCell><StatusChip value={currentStatus} /></TableCell><TableCell align="right"><Stack direction="row" justifyContent="flex-end" spacing={.5}><Button size="small" onClick={() => edit(item)}>Edit</Button>{currentStatus === "ACTIVE" ? <Button size="small" color="warning" onClick={() => setPendingAction({ item, action: "suspend" })}>Suspend</Button> : null}{["DRAFT", "SUSPENDED", "INACTIVE"].includes(currentStatus) ? <Button size="small" onClick={() => setPendingAction({ item, action: "activate" })}>Activate</Button> : null}{["ACTIVE", "SUSPENDED", "DRAFT", "EXPIRED"].includes(currentStatus) ? <Button size="small" color="warning" onClick={() => setPendingAction({ item, action: "terminate" })}>Terminate</Button> : null}{currentStatus !== "INACTIVE" ? <Button size="small" color="error" onClick={() => setPendingAction({ item, action: "deactivate" })}>Deactivate</Button> : null}</Stack></TableCell></TableRow>; })}</TableBody>
      </Table><TablePagination component="div" count={total} page={page} rowsPerPage={10} rowsPerPageOptions={[10]} onPageChange={(_, next) => setPage(next)} />
    </DataTableShell>
    <Dialog open={editorOpen} onClose={saving ? undefined : () => setEditorOpen(false)} fullWidth maxWidth="md"><DialogTitle>{editing ? "Edit contract" : "Add contract"}</DialogTitle><DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
      <Autocomplete options={orgOptions} value={selectedOrganization} getOptionLabel={item => item.name ?? ""} isOptionEqualToValue={(left, right) => left.id === right.id} inputValue={orgSearch} onInputChange={(_, value) => setOrgSearch(value)} onChange={(_, value) => setForm(current => ({ ...current, organizationId: value?.id ?? 0 }))} renderInput={params => <TextField {...params} label="Organization" required /> } />
      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(2,minmax(0,1fr))" } }}>
        {textField("contractName", "Contract name")}
        <TextField select label="Contract type" value={form.contractType} onChange={event => setForm(current => ({ ...current, contractType: event.target.value as ContractUpsertRequest["contractType"] }))}>{contractTypes.map(value => <MenuItem key={value} value={value}>{label(value)}</MenuItem>)}</TextField>
        <TextField select label="Billing model" value={form.billingModel ?? ""} onChange={event => setForm(current => ({ ...current, billingModel: event.target.value ? event.target.value as ContractUpsertRequest["billingModel"] : undefined }))}><MenuItem value="">Not specified</MenuItem>{billingModels.map(value => <MenuItem key={value} value={value}>{label(value)}</MenuItem>)}</TextField>
        <TextField select label="Invoice frequency" value={form.invoiceFrequency ?? ""} onChange={event => setForm(current => ({ ...current, invoiceFrequency: event.target.value ? event.target.value as ContractUpsertRequest["invoiceFrequency"] : undefined }))}><MenuItem value="">Not specified</MenuItem>{["WEEKLY", "BIWEEKLY", "MONTHLY", "QUARTERLY", "PER_TRIP", "OTHER"].map(value => <MenuItem key={value} value={value}>{label(value)}</MenuItem>)}</TextField>
        <TextField type="date" label="Start date" value={form.startDate ?? ""} onChange={event => setForm(current => ({ ...current, startDate: event.target.value || undefined }))} InputLabelProps={{ shrink: true }} />
        <TextField type="date" label="End date" value={form.endDate ?? ""} onChange={event => setForm(current => ({ ...current, endDate: event.target.value || undefined }))} InputLabelProps={{ shrink: true }} />
        <TextField type="date" label="Renewal date" value={form.renewalDate ?? ""} onChange={event => setForm(current => ({ ...current, renewalDate: event.target.value || undefined }))} InputLabelProps={{ shrink: true }} />
      </Box>
      <Autocomplete<(typeof serviceTypes)[number], true> multiple options={[...serviceTypes]} value={form.serviceTypesCovered ?? []} getOptionLabel={label} onChange={(_, value) => setForm(current => ({ ...current, serviceTypesCovered: value }))} renderInput={params => <TextField {...params} label="Services covered" />} />
      {textField("description", "Description")}{textField("serviceWindowNotes", "Service window notes")}{textField("rateNotes", "Rate notes")}{textField("termsAndConditionsSummary", "Terms summary")}{textField("notes", "Internal notes")}
    </Stack></DialogContent><DialogActions><Button onClick={() => setEditorOpen(false)} disabled={saving}>Cancel</Button><Button variant="contained" onClick={() => void save()} disabled={saving || !form.contractName.trim() || !form.organizationId}>{saving ? "Saving…" : editing ? "Save changes" : "Create contract"}</Button></DialogActions></Dialog>
    <ConfirmDialog open={Boolean(pendingAction)} title={`${pendingAction?.action === "terminate" ? "Terminate" : pendingAction?.action === "suspend" ? "Suspend" : pendingAction?.action === "deactivate" ? "Deactivate" : "Activate"} contract?`} description="This status change affects future service and billing workflows." confirmLabel={pendingAction?.action ? pendingAction.action[0].toUpperCase() + pendingAction.action.slice(1) : "Update"} loading={actionLoading} onCancel={() => setPendingAction(null)} onConfirm={() => void runAction()} />
  </Stack>;
}
