import { useEffect, useState } from "react";
import { Alert, Stack, Typography } from "@mui/material";
import { useLocation } from "react-router-dom";
import { LoadingState } from "../../../shared/components/LoadingState";
import { PageCard } from "../../../shared/components/PageCard";
import { PublicSection } from "../../public/components/PublicSection";
import { LegalResourceNav } from "../../public/components/LegalResourceNav";
import { legalApi, type LegalDocument } from "../api/legalApi";

export function LegalDocumentPublicPage() {
  const { pathname } = useLocation();
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  const documentId = normalizedPath === "/terms-of-use" ? "TERMS_OF_USE" : "PRIVACY_POLICY";
  const currentPath = documentId === "TERMS_OF_USE" ? "/terms-of-use" : "/privacy-policy";
  const [documents, setDocuments] = useState<LegalDocument[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    legalApi.currentDocuments()
      .then(result => { if (active) setDocuments(result); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);

  if (!documents && !error) {
    return <LoadingState title="Loading legal document" description="The current document is being retrieved." />;
  }

  const document = documents?.find(item => item.id === documentId);
  return (
    <Stack spacing={{ xs: 5, md: 7 }}>
      <PublicSection
        eyebrow="Legal document"
        title={document?.title ?? (documentId === "TERMS_OF_USE" ? "Terms of Use" : "Privacy Policy")}
        description="Read the current Bakaroo Transport legal document."
      >
        <Stack spacing={3}>
          <LegalResourceNav currentPath={currentPath} />
          {error ? (
            <Alert severity="error">
              This document could not be loaded. Please try again later.
            </Alert>
          ) : null}
          {document?.draft ? (
            <Alert severity="warning">
              {document.draftNotice} Counsel approval is required before production use.
            </Alert>
          ) : null}
          {document ? (
            <>
              <Typography color="text.secondary">
                Version {document.version} · {document.effectiveDate}
              </Typography>
              {document.sections.map(section => (
                <PageCard key={section.heading}>
                  <Stack spacing={1.5}>
                    <Typography variant="h5">{section.heading}</Typography>
                    {section.paragraphs.map((paragraph, index) => (
                      <Typography key={`${section.heading}-${index}`} color="text.secondary">
                        {paragraph}
                      </Typography>
                    ))}
                  </Stack>
                </PageCard>
              ))}
            </>
          ) : null}
        </Stack>
      </PublicSection>
    </Stack>
  );
}
