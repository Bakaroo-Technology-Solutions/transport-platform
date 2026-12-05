import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { ConfirmDialog } from "../../../shared/components/ConfirmDialog";
import { PageCard } from "../../../shared/components/PageCard";
import { SectionHeader } from "../../../shared/components/SectionHeader";
import { getApiErrorMessage } from "../../../shared/api/client";
import {
  legalApi,
  type LegalDocumentAdmin,
  type LegalDocumentSection,
} from "../api/legalApi";

type EditableDocument = Pick<
  LegalDocumentAdmin,
  "title" | "effectiveDate" | "draft" | "draftNotice" | "sections"
>;

function editableDocument(document: LegalDocumentAdmin): EditableDocument {
  return {
    title: document.title,
    effectiveDate: document.effectiveDate,
    draft: document.draft,
    draftNotice: document.draftNotice,
    sections: document.sections.map((section) => ({
      heading: section.heading,
      paragraphs: [...section.paragraphs],
    })),
  };
}

export function PlatformLegalDocumentsPage() {
  const [documents, setDocuments] = useState<LegalDocumentAdmin[]>([]);
  const [selectedId, setSelectedId] =
    useState<LegalDocumentAdmin["id"]>("PRIVACY_POLICY");
  const [form, setForm] = useState<EditableDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const selected = useMemo(
    () => documents.find((document) => document.id === selectedId) ?? null,
    [documents, selectedId],
  );
  const hasUnsavedEdits = Boolean(
    selected && form && JSON.stringify(form) !== JSON.stringify(editableDocument(selected)),
  );

  useEffect(() => {
    let active = true;
    legalApi
      .adminDocuments()
      .then((result) => {
        if (!active) return;
        setDocuments(result);
        const initial = result.find((document) => document.id === selectedId) ?? result[0];
        if (initial) {
          setSelectedId(initial.id);
          setForm(editableDocument(initial));
        }
        setError(null);
      })
      .catch((cause) => {
        if (active) setError(getApiErrorMessage(cause, "Legal documents could not be loaded."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function replaceSelected(result: LegalDocumentAdmin) {
    setDocuments((current) =>
      current.map((document) => (document.id === result.id ? result : document)),
    );
    setForm(editableDocument(result));
  }

  function updateForm(update: Partial<EditableDocument>) {
    setForm((current) => (current ? { ...current, ...update } : current));
  }

  function updateSection(index: number, update: Partial<LegalDocumentSection>) {
    if (!form) return;
    const sections = form.sections.map((section, currentIndex) =>
      currentIndex === index ? { ...section, ...update } : section,
    );
    updateForm({ sections });
  }

  function updateParagraph(sectionIndex: number, paragraphIndex: number, value: string) {
    if (!form) return;
    const sections = form.sections.map((section, currentSection) =>
      currentSection === sectionIndex
        ? {
            ...section,
            paragraphs: section.paragraphs.map((paragraph, currentParagraph) =>
              currentParagraph === paragraphIndex ? value : paragraph,
            ),
          }
        : section,
    );
    updateForm({ sections });
  }

  function validateForm() {
    if (!form || !selected) return false;
    if (
      !form.title.trim() ||
      !form.effectiveDate.trim() ||
      form.sections.length === 0 ||
      form.sections.some(
        (section) =>
          !section.heading.trim() ||
          section.paragraphs.length === 0 ||
          section.paragraphs.some((paragraph) => !paragraph.trim()),
      )
    ) {
      setError("Enter a title, effective date, and at least one complete section and paragraph.");
      return false;
    }
    return true;
  }

  async function saveDraft() {
    if (!validateForm() || !selected || !form) return;
    setBusy(true);
    setError(null);
    try {
      replaceSelected(await legalApi.saveDraft(selected, form));
      setNotice("Draft saved. Publishing will make a new version current and require users to accept it again.");
    } catch (cause) {
      setError(getApiErrorMessage(cause, "The legal document draft could not be saved."));
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      replaceSelected(await legalApi.publish(selected));
      setConfirmPublish(false);
      setNotice("Legal document published. Users must accept the new version before continuing.");
    } catch (cause) {
      setConfirmPublish(false);
      setError(getApiErrorMessage(cause, "The legal document could not be published."));
    } finally {
      setBusy(false);
    }
  }

  function changeDocument(documentId: LegalDocumentAdmin["id"]) {
    const next = documents.find((document) => document.id === documentId);
    if (!next) return;
    setSelectedId(documentId);
    setForm(editableDocument(next));
    setError(null);
    setNotice(null);
  }

  return (
    <Stack spacing={3}>
      <SectionHeader
        title="Legal documents"
        description="Edit and publish the Privacy Policy and Terms of Use shown to users."
      >
        <Button
          disabled={busy || loading}
          onClick={() => {
            setLoading(true);
            legalApi
              .adminDocuments()
              .then((result) => {
                setDocuments(result);
                const refreshed = result.find((document) => document.id === selectedId);
                if (refreshed) setForm(editableDocument(refreshed));
                setError(null);
              })
              .catch((cause) =>
                setError(getApiErrorMessage(cause, "Legal documents could not be refreshed.")),
              )
              .finally(() => setLoading(false));
          }}
        >
          Refresh
        </Button>
      </SectionHeader>
      {error ? <Alert severity="error">{error}</Alert> : null}
      {notice ? (
        <Alert severity="success" onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      ) : null}
      {loading ? (
        <Typography role="status">Loading legal documents…</Typography>
      ) : selected && form ? (
        <>
          <PageCard>
            <Stack spacing={2}>
              <TextField
                select
                label="Document"
                value={selectedId}
                onChange={(event) =>
                  changeDocument(event.target.value as LegalDocumentAdmin["id"])
                }
                disabled={busy}
              >
                <MenuItem value="PRIVACY_POLICY">Privacy Policy</MenuItem>
                <MenuItem value="TERMS_OF_USE">Terms of Use</MenuItem>
              </TextField>
              <Alert severity={hasUnsavedEdits || selected.hasUnpublishedChanges ? "warning" : "info"}>
                Current version: {selected.version}.{" "}
                {hasUnsavedEdits
                  ? "You have unsaved edits. Save them before publishing."
                  : selected.hasUnpublishedChanges
                    ? "There are saved changes that have not been published."
                    : "No unpublished saved changes."}
              </Alert>
              <TextField
                label="Document title"
                value={form.title}
                onChange={(event) => updateForm({ title: event.target.value })}
                disabled={busy}
                required
              />
              <TextField
                label="Effective date"
                value={form.effectiveDate}
                onChange={(event) => updateForm({ effectiveDate: event.target.value })}
                disabled={busy}
                required
                helperText="Displayed to users as the document's effective date."
              />
              <FormControlLabel
                label="Mark this document as a draft"
                control={
                  <Checkbox
                    checked={form.draft}
                    onChange={(event) => updateForm({ draft: event.target.checked })}
                    disabled={busy}
                  />
                }
              />
              {form.draft ? (
                <TextField
                  label="Draft notice"
                  value={form.draftNotice ?? ""}
                  onChange={(event) =>
                    updateForm({ draftNotice: event.target.value || null })
                  }
                  disabled={busy}
                  multiline
                  minRows={2}
                />
              ) : null}
            </Stack>
          </PageCard>
          <Stack spacing={2}>
            <Typography variant="h5">Sections</Typography>
            {form.sections.map((section, sectionIndex) => (
              <PageCard key={sectionIndex}>
                <Stack spacing={2}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                      label={`Section ${sectionIndex + 1} heading`}
                      value={section.heading}
                      onChange={(event) =>
                        updateSection(sectionIndex, { heading: event.target.value })
                      }
                      disabled={busy}
                      required
                      fullWidth
                    />
                    <Button
                      color="error"
                      disabled={busy || form.sections.length <= 1}
                      onClick={() =>
                        updateForm({
                          sections: form.sections.filter((_, index) => index !== sectionIndex),
                        })
                      }
                    >
                      Remove
                    </Button>
                  </Stack>
                  {section.paragraphs.map((paragraph, paragraphIndex) => (
                    <Stack
                      key={paragraphIndex}
                      direction={{ xs: "column", sm: "row" }}
                      spacing={1}
                      alignItems="flex-start"
                    >
                      <TextField
                        label={`Paragraph ${paragraphIndex + 1}`}
                        value={paragraph}
                        onChange={(event) =>
                          updateParagraph(sectionIndex, paragraphIndex, event.target.value)
                        }
                        disabled={busy}
                        required
                        multiline
                        minRows={3}
                        fullWidth
                      />
                      <Button
                        color="error"
                        disabled={busy || section.paragraphs.length <= 1}
                        onClick={() =>
                          updateSection(sectionIndex, {
                            paragraphs: section.paragraphs.filter(
                              (_, index) => index !== paragraphIndex,
                            ),
                          })
                        }
                      >
                        Remove
                      </Button>
                    </Stack>
                  ))}
                  <Button
                    disabled={busy}
                    onClick={() =>
                      updateSection(sectionIndex, {
                        paragraphs: [...section.paragraphs, ""],
                      })
                    }
                    sx={{ alignSelf: "flex-start" }}
                  >
                    Add paragraph
                  </Button>
                </Stack>
              </PageCard>
            ))}
            <Button
              disabled={busy}
              onClick={() =>
                updateForm({
                  sections: [...form.sections, { heading: "", paragraphs: [""] }],
                })
              }
              sx={{ alignSelf: "flex-start" }}
            >
              Add section
            </Button>
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <Button variant="contained" disabled={busy} onClick={() => void saveDraft()}>
              Save draft
            </Button>
            <Button
              color="secondary"
              variant="outlined"
              disabled={
                busy ||
                hasUnsavedEdits ||
                !selected.hasSavedDraft ||
                !selected.hasUnpublishedChanges
              }
              onClick={() => setConfirmPublish(true)}
            >
              Publish new version
            </Button>
          </Stack>
        </>
      ) : null}
      <ConfirmDialog
        open={confirmPublish}
        title="Publish legal document"
        description="Publishing makes this document version current immediately. All users will need to review and accept the new version before continuing. Confirm that the content is approved for publication."
        confirmLabel="Publish document"
        loading={busy}
        onCancel={() => setConfirmPublish(false)}
        onConfirm={() => void publish()}
      />
    </Stack>
  );
}
