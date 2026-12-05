import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Button,
  Checkbox,
  FormControlLabel,
  Stack,
  Typography,
} from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { PageCard } from "../../../shared/components/PageCard";
import { LoadingState } from "../../../shared/components/LoadingState";
import { getApiErrorMessage } from "../../../shared/api/client";
import { useAuth } from "../../auth/context/AuthContext";
import { legalApi, type LegalDocument } from "../api/legalApi";

export function LegalConsentPage() {
  const navigate = useNavigate();
  const {
    getDefaultRoute,
    legalConsentError,
    legalConsentStatus,
    refreshLegalConsent,
    signOut,
  } = useAuth();
  const [documents, setDocuments] = useState<LegalDocument[] | null>(null);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPrivacyAccepted(false);
    setTermsAccepted(false);
    try {
      setDocuments(await legalApi.currentDocuments());
    } catch (caughtError) {
      setError(getApiErrorMessage(caughtError, "The current legal documents could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  const privacy = documents?.find((document) => document.id === "PRIVACY_POLICY");
  const terms = documents?.find((document) => document.id === "TERMS_OF_USE");
  const versionsMatch = Boolean(
    privacy &&
      terms &&
      legalConsentStatus &&
      privacy.version === legalConsentStatus.privacyVersion &&
      terms.version === legalConsentStatus.termsVersion,
  );

  async function accept() {
    if (!privacy || !terms || !versionsMatch || !privacyAccepted || !termsAccepted) return;
    setSaving(true);
    setError(null);
    try {
      const status = await legalApi.acceptCurrentDocuments({
        privacyVersion: privacy.version,
        termsVersion: terms.version,
        privacyAccepted: true,
        termsAccepted: true,
      });
      await refreshLegalConsent();
      if (!status.required) navigate(getDefaultRoute(), { replace: true });
    } catch (caughtError) {
      setError(getApiErrorMessage(caughtError, "Your acceptance could not be saved. Please try again."));
      await loadDocuments();
      await refreshLegalConsent();
    } finally {
      setSaving(false);
    }
  }

  if (loading && !documents) {
    return <LoadingState title="Loading required documents" description="The current Privacy Policy and Terms of Use are being retrieved." />;
  }

  return (
    <PageCard>
      <Stack spacing={2.5}>
        <Typography variant="h4" component="h1">Review and accept</Typography>
        <Typography color="text.secondary">
          You must review and separately accept both current documents before using your workspace.
        </Typography>
        {privacy?.draft || terms?.draft ? (
          <Alert severity="warning">
            {privacy?.draftNotice ?? terms?.draftNotice} These drafts need counsel approval before production release.
          </Alert>
        ) : null}
        {error || legalConsentError ? (
          <Alert
            severity="error"
            action={<Button onClick={() => { void loadDocuments(); void refreshLegalConsent(); }}>Retry</Button>}
          >
            {error ?? "Your acceptance status could not be checked. Retry before continuing."}
          </Alert>
        ) : null}
        {!versionsMatch && documents && !error ? (
          <Alert severity="info">
            The document versions are being refreshed. Retry if this message remains.
            <Button onClick={() => { void loadDocuments(); void refreshLegalConsent(); }}>Refresh</Button>
          </Alert>
        ) : null}
        {privacy ? (
          <>
            <Accordion defaultExpanded>
              <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>
                <Stack>
                  <Typography fontWeight={700}>{privacy.title}</Typography>
                  <Typography variant="caption" color="text.secondary">Version {privacy.version} · {privacy.effectiveDate}</Typography>
                </Stack>
              </AccordionSummary>
              <AccordionDetails>
                <Stack spacing={2}>
                  {privacy.sections.map((section) => (
                    <Stack key={section.heading} spacing={0.75}>
                      <Typography variant="h6">{section.heading}</Typography>
                      {section.paragraphs.map((paragraph, index) => (
                        <Typography key={`${section.heading}-${index}`} color="text.secondary">{paragraph}</Typography>
                      ))}
                    </Stack>
                  ))}
                </Stack>
              </AccordionDetails>
            </Accordion>
            <FormControlLabel
              control={<Checkbox checked={privacyAccepted} onChange={(event) => setPrivacyAccepted(event.target.checked)} />}
              label="I have read and agree to the Privacy Policy."
            />
          </>
        ) : null}
        {terms ? (
          <>
            <Accordion defaultExpanded>
              <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>
                <Stack>
                  <Typography fontWeight={700}>{terms.title}</Typography>
                  <Typography variant="caption" color="text.secondary">Version {terms.version} · {terms.effectiveDate}</Typography>
                </Stack>
              </AccordionSummary>
              <AccordionDetails>
                <Stack spacing={2}>
                  {terms.sections.map((section) => (
                    <Stack key={section.heading} spacing={0.75}>
                      <Typography variant="h6">{section.heading}</Typography>
                      {section.paragraphs.map((paragraph, index) => (
                        <Typography key={`${section.heading}-${index}`} color="text.secondary">{paragraph}</Typography>
                      ))}
                    </Stack>
                  ))}
                </Stack>
              </AccordionDetails>
            </Accordion>
            <FormControlLabel
              control={<Checkbox checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} />}
              label="I have read and agree to the Terms of Use."
            />
          </>
        ) : null}
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
          <Button
            variant="contained"
            onClick={() => void accept()}
            disabled={saving || loading || !versionsMatch || !privacyAccepted || !termsAccepted}
          >
            {saving ? "Saving acceptance…" : "Accept both and continue"}
          </Button>
          <Button variant="text" onClick={signOut} disabled={saving}>Sign out</Button>
        </Stack>
      </Stack>
    </PageCard>
  );
}
