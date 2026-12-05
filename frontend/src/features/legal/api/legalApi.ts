import { apiClient, unwrapResponse } from "../../../shared/api/client";

export interface LegalDocumentSection {
  heading: string;
  paragraphs: string[];
}

export interface LegalDocument {
  id: "PRIVACY_POLICY" | "TERMS_OF_USE";
  version: string;
  title: string;
  effectiveDate: string;
  draft: boolean;
  draftNotice: string | null;
  sections: LegalDocumentSection[];
}

export interface LegalDocumentAdmin extends LegalDocument {
  draftRevision: number;
  publishedRevision: number;
  hasSavedDraft: boolean;
  hasUnpublishedChanges: boolean;
}

export interface LegalConsentStatus {
  privacyVersion: string;
  termsVersion: string;
  privacyAccepted: boolean;
  termsAccepted: boolean;
  required: boolean;
}

export const legalApi = {
  async currentDocuments() {
    const response = await apiClient.get("/v1/legal/documents/current");
    return unwrapResponse<LegalDocument[]>(response.data);
  },

  async consentStatus() {
    const response = await apiClient.get("/v1/legal/consents/status");
    return unwrapResponse<LegalConsentStatus>(response.data);
  },

  async acceptCurrentDocuments(input: {
    privacyVersion: string;
    termsVersion: string;
    privacyAccepted: boolean;
    termsAccepted: boolean;
  }) {
    const response = await apiClient.post("/v1/legal/consents", input);
    return unwrapResponse<LegalConsentStatus>(response.data);
  },

  async adminDocuments() {
    const response = await apiClient.get("/platform/legal-documents");
    return unwrapResponse<LegalDocumentAdmin[]>(response.data);
  },

  async saveDraft(document: LegalDocumentAdmin, input: Omit<LegalDocument, "id" | "version">) {
    const response = await apiClient.put(
      `/platform/legal-documents/${document.id}/draft`,
      { ...input, draftRevision: document.draftRevision },
    );
    return unwrapResponse<LegalDocumentAdmin>(response.data);
  },

  async publish(document: LegalDocumentAdmin) {
    const response = await apiClient.post(
      `/platform/legal-documents/${document.id}/publish`,
      {
        draftRevision: document.draftRevision,
        expectedCurrentVersion: document.version,
      },
    );
    return unwrapResponse<LegalDocumentAdmin>(response.data);
  },
};
