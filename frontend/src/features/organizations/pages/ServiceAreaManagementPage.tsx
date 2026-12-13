import AddRoundedIcon from "@mui/icons-material/AddRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TablePagination, TableRow, TextField, Typography } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import type { ServiceAreaResponse, ServiceAreaUpsertRequest } from "../../../shared/api/generated/contracts";
import { AdminFilterBar } from "../../../shared/components/AdminFilterBar";
import { BusinessErrorState } from "../../../shared/components/BusinessErrorState";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { DataTableShell } from "../../../shared/components/DataTableShell";
import { SectionHeader } from "../../../shared/components/SectionHeader";
import { StatusChip } from "../../../shared/components/StatusChip";
import { normalizeBusinessError } from "../../../shared/api/businessError";
import { useToast } from "../../../shared/providers/ToastProvider";
import { serviceAreasApi } from "../api/serviceAreasApi";

const coverageTypes = ["CITY", "ZIP_CODE", "COUNTY", "CUSTOM_ZONE"] as const;
const serviceTypes = ["GENERAL_TRANSPORT", "SCHOOL_TRANSPORT", "NEMT", "DIALYSIS", "EMPLOYER_COMMUTER", "ADA_PARATRANSIT", "SHUTTLE", "OTHER"] as const;
const blank: ServiceAreaUpsertRequest = { name: "", coverageType: "CITY" };

export function ServiceAreaManagementPage() {
  const { showError, showSuccess } = useToast();
  const [items, setItems] = useState<ServiceAreaResponse[]>([]);
  const [total, setTotal] = useState(0);
  const [keyword, setKeyword] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [coverageType, setCoverageType] = useState("");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ReturnType<typeof normalizeBusinessError> | null>(null);
  const requestId = useRef(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceAreaResponse | null>(null);
  const [form, setForm] = useState<ServiceAreaUpsertRequest>(blank);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<{ item: ServiceAreaResponse; action: "activate" | "deactivate" } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  async function load() {
    const current = ++requestId.current;
    setLoading(true); setError(null);
    try {
      const result = await serviceAreasApi.search({ keyword: search, status, coverageType, page, size: 10 });
      if (current !== requestId.current) return;
      setItems(result.items); setTotal(result.totalElements);
    } catch (caught) {
      if (current === requestId.current) setError(normalizeBusinessError(caught, "Service areas could not be loaded."));
    } finally { if (current === requestId.current) setLoading(false); }
  }

  useEffect(() => { const timer = window.setTimeout(() => { setSearch(keyword); setPage(0); }, 250); return () => window.clearTimeout(timer); }, [keyword]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 200); return () => { window.clearTimeout(timer); requestId.current++; }; }, [search, status, coverageType, page]);

  function create() { setEditing(null); setForm({ ...blank }); setEditorOpen(true); }
  function edit(item: ServiceAreaResponse) {
    setEditing(item);
    setForm({ name: item.name ?? "", description: item.description ?? undefined, coverageType: item.coverageType ?? "CITY", city: item.city ?? undefined, state: item.state ?? undefined, zipCode: item.zipCode ?? undefined, county: item.county ?? undefined, serviceTypesSupported: item.serviceTypesSupported, operatingDaysSummary: item.operatingDaysSummary ?? undefined, operatingHoursSummary: item.operatingHoursSummary ?? undefined, notes: item.notes ?? undefined });
    setEditorOpen(true);
  }
  async function save() {
    if (!form.name.trim()) return;
    const coverageFields = { CITY: form.city, ZIP_CODE: form.zipCode, COUNTY: form.county, CUSTOM_ZONE: form.description };
    if (!coverageFields[form.coverageType ?? "CITY"]?.trim()) {
      showError(new Error("Coverage details are required."), `Add ${form.coverageType === "ZIP_CODE" ? "a ZIP or postal code" : form.coverageType === "COUNTY" ? "a county" : form.coverageType === "CUSTOM_ZONE" ? "a custom zone description" : "a city"} for this coverage type.`);
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, name: form.name.trim() };
      const saved = editing?.id ? await serviceAreasApi.update(editing.id, payload) : await serviceAreasApi.create(payload);
      setItems(current => editing ? current.map(item => item.id === saved.id ? saved : item) : current);
      showSuccess(editing ? "Service area updated." : "Service area created.");
      setEditorOpen(false); void load();
    } catch (caught) { showError(caught, "Service area could not be saved."); }
    finally { setSaving(false); }
  }
  async function runAction() {
    if (!pending?.item.id) return;
    setActionLoading(true);
    try {
      const updated = await serviceAreasApi[pending.action](pending.item.id);
      setItems(current => current.map(item => item.id === updated.id ? updated : item));
      showSuccess(`Service area ${pending.action === "activate" ? "activated" : "deactivated"}.`);
      setPending(null); void load();
    } catch (caught) { showError(caught, "Service area status could not be changed."); }
    finally { setActionLoading(false); }
  }
  const textField = (key: "name" | "description" | "city" | "state" | "zipCode" | "county" | "operatingDaysSummary" | "operatingHoursSummary" | "notes", title: string) => <TextField label={title} value={form[key] ?? ""} onChange={event => setForm(current => ({ ...current, [key]: event.target.value }))} />;
  const display = (value: string) => value.replaceAll("_", " ");

  return <Stack spacing={2}>
    <SectionHeader title="Service areas" description="Define where your organization provides transportation services."><Button variant="contained" startIcon={<AddRoundedIcon />} onClick={create}>Add service area</Button></SectionHeader>
    <AdminFilterBar stackProps={{ direction: "row", flexWrap: "wrap" }}>
      <TextField label="Search service areas" value={keyword} onChange={event => setKeyword(event.target.value)} InputProps={{ startAdornment: <SearchRoundedIcon fontSize="small" sx={{ mr: 1, color: "text.secondary" }} /> }} />
      <TextField select label="Status" value={status} onChange={event => { setStatus(event.target.value); setPage(0); }}><MenuItem value="">All statuses</MenuItem><MenuItem value="ACTIVE">Active</MenuItem><MenuItem value="INACTIVE">Inactive</MenuItem></TextField>
      <TextField select label="Coverage type" value={coverageType} onChange={event => { setCoverageType(event.target.value); setPage(0); }}><MenuItem value="">All coverage types</MenuItem>{coverageTypes.map(value => <MenuItem key={value} value={value}>{display(value)}</MenuItem>)}</TextField>
    </AdminFilterBar>
    {error ? <BusinessErrorState error={error} onRetry={() => void load()} /> : null}
    <DataTableShell loading={loading} empty={!error && items.length === 0} emptyTitle="No service areas found" emptyDescription="Add a service area or adjust the filters.">
      <Table size="small" aria-label="Service areas"><TableHead><TableRow><TableCell>Service area</TableCell><TableCell>Coverage</TableCell><TableCell>Services</TableCell><TableCell>Operating hours</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
        <TableBody>{items.map(item => <TableRow key={item.id}><TableCell><Stack><Typography fontWeight={700}>{item.name}</Typography><Typography variant="caption" color="text.secondary">{item.areaCode || "No code"}</Typography></Stack></TableCell><TableCell>{display(item.coverageType ?? "CITY")} · {[item.city, item.state, item.zipCode, item.county].filter(Boolean).join(", ") || "—"}</TableCell><TableCell>{(item.serviceTypesSupported ?? []).map(display).join(", ") || "All configured services"}</TableCell><TableCell>{item.operatingDaysSummary || "—"}{item.operatingHoursSummary ? ` · ${item.operatingHoursSummary}` : ""}</TableCell><TableCell><StatusChip value={item.status ?? "INACTIVE"} /></TableCell><TableCell align="right"><Stack direction="row" justifyContent="flex-end" spacing={.5}><Button size="small" onClick={() => edit(item)}>Edit</Button>{item.status === "ACTIVE" ? <Button size="small" color="error" onClick={() => setPending({ item, action: "deactivate" })}>Deactivate</Button> : <Button size="small" onClick={() => setPending({ item, action: "activate" })}>Activate</Button>}</Stack></TableCell></TableRow>)}</TableBody>
      </Table><TablePagination component="div" count={total} page={page} rowsPerPage={10} rowsPerPageOptions={[10]} onPageChange={(_, next) => setPage(next)} />
    </DataTableShell>
    <Dialog open={editorOpen} onClose={saving ? undefined : () => setEditorOpen(false)} fullWidth maxWidth="md"><DialogTitle>{editing ? "Edit service area" : "Add service area"}</DialogTitle><DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "repeat(2,minmax(0,1fr))" } }}>
        {textField("name", "Name")}
        <TextField select label="Coverage type" value={form.coverageType} onChange={event => setForm(current => ({ ...current, coverageType: event.target.value as ServiceAreaUpsertRequest["coverageType"] }))}>{coverageTypes.map(value => <MenuItem key={value} value={value}>{display(value)}</MenuItem>)}</TextField>
        {form.coverageType === "CITY" ? textField("city", "City") : null}{form.coverageType === "ZIP_CODE" ? textField("zipCode", "ZIP / postal code") : null}{form.coverageType === "COUNTY" ? textField("county", "County") : null}{form.coverageType === "CUSTOM_ZONE" ? textField("description", "Custom zone details") : null}{form.coverageType !== "CUSTOM_ZONE" ? textField("state", "State / province") : null}
        {textField("operatingDaysSummary", "Operating days")}{textField("operatingHoursSummary", "Operating hours")}
      </Box>
      <Autocomplete<(typeof serviceTypes)[number], true> multiple options={[...serviceTypes]} value={form.serviceTypesSupported ?? []} getOptionLabel={display} onChange={(_, value) => setForm(current => ({ ...current, serviceTypesSupported: value }))} renderInput={params => <TextField {...params} label="Services supported" />} />
      {textField("description", "Description")}{textField("notes", "Notes")}
    </Stack></DialogContent><DialogActions><Button onClick={() => setEditorOpen(false)} disabled={saving}>Cancel</Button><Button variant="contained" onClick={() => void save()} disabled={saving || !form.name.trim()}>{saving ? "Saving…" : editing ? "Save changes" : "Create service area"}</Button></DialogActions></Dialog>
    <ConfirmDialog open={Boolean(pending)} title={`${pending?.action === "activate" ? "Activate" : "Deactivate"} service area?`} description="This changes whether new rides can use this coverage area." confirmLabel={pending?.action === "activate" ? "Activate" : "Deactivate"} loading={actionLoading} onCancel={() => setPending(null)} onConfirm={() => void runAction()} />
  </Stack>;
}
