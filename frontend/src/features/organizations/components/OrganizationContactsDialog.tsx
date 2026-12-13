import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import type { OrganizationContactResponse, OrganizationResponse } from "../../../shared/api/generated/contracts";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { EmptyState } from "../../../shared/components/EmptyState";
import { LoadingState } from "../../../shared/components/LoadingState";
import { StatusChip } from "../../../shared/components/StatusChip";
import { getApiErrorMessage } from "../../../shared/api/client";
import { useToast } from "../../../shared/providers/ToastProvider";
import { organizationContactsApi, type OrganizationContactUpsertRequest } from "../api/organizationContactsApi";

const emptyForm: OrganizationContactUpsertRequest = { firstName: "", lastName: "", primary: false };
type ContactTextField = "firstName" | "lastName" | "title" | "department" | "email" | "phone" | "alternatePhone" | "notes";

export function OrganizationContactsDialog({ organization, open, onClose }: {
  organization: OrganizationResponse | null;
  open: boolean;
  onClose: () => void;
}) {
  const { showError, showSuccess } = useToast();
  const [contacts, setContacts] = useState<OrganizationContactResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<OrganizationContactResponse | null>(null);
  const [form, setForm] = useState<OrganizationContactUpsertRequest>(emptyForm);
  const [pendingDeactivate, setPendingDeactivate] = useState<OrganizationContactResponse | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const requestId = useRef(0);

  async function load() {
    if (!organization?.id) return;
    const current = ++requestId.current;
    setContacts([]);
    setLoading(true);
    setLoadError(null);
    try {
      const records = await organizationContactsApi.list(organization.id);
      if (current === requestId.current) setContacts(records);
    } catch (error) {
      if (current === requestId.current) setLoadError(getApiErrorMessage(error, "Contacts could not be loaded."));
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    setEditorOpen(false);
    setEditing(null);
    setForm({ ...emptyForm });
    setPendingDeactivate(null);
    setSaving(false);
    setActionLoading(false);
    if (open) void load();
    else requestId.current += 1;
    return () => { requestId.current += 1; };
  }, [open, organization?.id]);

  function startCreate() {
    setEditing(null);
    setForm({ ...emptyForm });
    setEditorOpen(true);
  }

  function startEdit(contact: OrganizationContactResponse) {
    setEditing(contact);
    setForm({
      firstName: contact.firstName ?? "",
      lastName: contact.lastName ?? "",
      title: contact.title ?? undefined,
      department: contact.department ?? undefined,
      email: contact.email ?? undefined,
      phone: contact.phone ?? undefined,
      alternatePhone: contact.alternatePhone ?? undefined,
      preferredCommunicationMethod: contact.preferredCommunicationMethod,
      primary: contact.primary ?? false,
      notes: contact.notes ?? undefined,
    });
    setEditorOpen(true);
  }

  async function save() {
    if (!organization?.id || !form.firstName.trim() || !form.lastName.trim()) return;
    const organizationId = organization.id;
    const operation = ++requestId.current;
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      showError(new Error("Enter a valid email address."), "Enter a valid email address.");
      return;
    }
    if (!form.email?.trim() && !form.phone?.trim()) {
      showError(new Error("Add a contact method."), "Add an email address or phone number.");
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, firstName: form.firstName.trim(), lastName: form.lastName.trim() };
      if (editing?.id) await organizationContactsApi.update(editing.id, payload);
      else await organizationContactsApi.create(organizationId, payload);
      if (operation !== requestId.current) return;
      showSuccess(editing ? "Contact updated." : "Contact added.");
      setEditorOpen(false);
      await load();
    } catch (error) {
      if (operation === requestId.current) showError(error, "Contact could not be saved.");
    } finally {
      if (operation === requestId.current) setSaving(false);
    }
  }

  async function makePrimary(contact: OrganizationContactResponse) {
    if (!contact.id) return;
    const operation = ++requestId.current;
    try {
      await organizationContactsApi.makePrimary(contact.id);
      if (operation !== requestId.current) return;
      showSuccess("Primary contact updated.");
      await load();
    } catch (error) {
      if (operation === requestId.current) showError(error, "Primary contact could not be changed.");
    }
  }

  async function deactivate() {
    if (!pendingDeactivate?.id) return;
    const operation = ++requestId.current;
    setActionLoading(true);
    try {
      await organizationContactsApi.deactivate(pendingDeactivate.id);
      if (operation !== requestId.current) return;
      showSuccess("Contact deactivated.");
      setPendingDeactivate(null);
      await load();
    } catch (error) {
      if (operation === requestId.current) showError(error, "Contact could not be deactivated.");
    } finally {
      if (operation === requestId.current) setActionLoading(false);
    }
  }

  async function activate(contact: OrganizationContactResponse) {
    if (!contact.id) return;
    const operation = ++requestId.current;
    try {
      await organizationContactsApi.activate(contact.id);
      if (operation !== requestId.current) return;
      showSuccess("Contact activated.");
      await load();
    } catch (error) {
      if (operation === requestId.current) showError(error, "Contact could not be activated.");
    }
  }

  const field = (name: ContactTextField, label: string, required = false) => (
    <TextField label={label} required={required} value={form[name] ?? ""} onChange={event => setForm(current => ({ ...current, [name]: event.target.value }))} />
  );

  return <>
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>{editorOpen ? (editing ? "Edit contact" : "Add contact") : `${organization?.name ?? "Organization"} contacts`}</DialogTitle>
      <DialogContent>
        {loadError ? <Alert severity="error" action={<Button size="small" onClick={() => void load()}>Retry</Button>}>{loadError}</Alert> : null}
        {editorOpen ? <Stack spacing={2} sx={{ pt: 1 }}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>{field("firstName", "First name", true)}{field("lastName", "Last name", true)}</Stack>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>{field("title", "Title")}{field("department", "Department")}</Stack>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>{field("email", "Email")}{field("phone", "Phone")}{field("alternatePhone", "Alternate phone")}</Stack>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField select label="Preferred contact" value={form.preferredCommunicationMethod ?? ""} onChange={event => setForm(current => ({ ...current, preferredCommunicationMethod: event.target.value ? event.target.value as OrganizationContactUpsertRequest["preferredCommunicationMethod"] : undefined }))}>
              <MenuItem value="">Not specified</MenuItem><MenuItem value="PHONE">Phone</MenuItem><MenuItem value="SMS">Text message</MenuItem><MenuItem value="EMAIL">Email</MenuItem>
            </TextField>
            <TextField select label="Primary contact" value={form.primary ? "true" : "false"} onChange={event => setForm(current => ({ ...current, primary: event.target.value === "true" }))}>
              <MenuItem value="false">No</MenuItem><MenuItem value="true">Yes</MenuItem>
            </TextField>
          </Stack>
          <TextField label="Notes" value={form.notes ?? ""} onChange={event => setForm(current => ({ ...current, notes: event.target.value }))} multiline minRows={2} />
        </Stack> : loading ? <LoadingState title="Loading contacts" /> : contacts.length ? <Table size="small" aria-label="Organization contacts">
          <TableHead><TableRow><TableCell>Contact</TableCell><TableCell>Contact details</TableCell><TableCell>Primary</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
          <TableBody>{contacts.map(contact => <TableRow key={contact.id}>
            <TableCell><Typography fontWeight={700}>{contact.firstName} {contact.lastName}</Typography><Typography variant="caption" color="text.secondary">{[contact.title, contact.department].filter(Boolean).join(" · ")}</Typography></TableCell>
            <TableCell>{contact.email || contact.phone || "—"}</TableCell>
            <TableCell>{contact.primary ? "Primary" : "—"}</TableCell>
            <TableCell><StatusChip value={contact.status ?? "INACTIVE"} /></TableCell>
            <TableCell align="right"><Stack direction="row" justifyContent="flex-end" spacing={.5}><Button size="small" onClick={() => startEdit(contact)}>Edit</Button>{contact.status === "ACTIVE" && !contact.primary ? <Button size="small" onClick={() => void makePrimary(contact)}>Make primary</Button> : null}{contact.status === "ACTIVE" ? <Button size="small" color="error" onClick={() => setPendingDeactivate(contact)}>Deactivate</Button> : <Button size="small" onClick={() => void activate(contact)}>Activate</Button>}</Stack></TableCell>
          </TableRow>)}</TableBody>
        </Table> : <EmptyState title="No contacts yet" description="Add a contact for this organization." />}
      </DialogContent>
      <DialogActions>
        {editorOpen ? <><Button onClick={() => setEditorOpen(false)} disabled={saving}>Back</Button><Button variant="contained" onClick={() => void save()} disabled={saving || !form.firstName.trim() || !form.lastName.trim()}>{saving ? "Saving…" : editing ? "Save contact" : "Add contact"}</Button></> : <><Button onClick={onClose}>Close</Button><Button variant="contained" startIcon={<AddRoundedIcon />} onClick={startCreate}>Add contact</Button></>}
      </DialogActions>
    </Dialog>
    <ConfirmDialog open={Boolean(pendingDeactivate)} title="Deactivate this contact?" description="This contact will no longer be available for new organization operations." confirmLabel="Deactivate" loading={actionLoading} onCancel={() => setPendingDeactivate(null)} onConfirm={() => void deactivate()} />
  </>;
}
