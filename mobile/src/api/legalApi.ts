import { apiClient, unwrapResponse } from "./client";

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
  draftNotice: string;
  sections: LegalDocumentSection[];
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
    return unwrapResponse<LegalDocument[]>(
      (await apiClient.get("/v1/legal/documents/current")).data,
    );
  },

  async consentStatus() {
    return unwrapResponse<LegalConsentStatus>(
      (await apiClient.get("/v1/legal/consents/status")).data,
    );
  },

  async acceptCurrentDocuments(input: {
    privacyVersion: string;
    termsVersion: string;
    privacyAccepted: boolean;
    termsAccepted: boolean;
  }) {
    return unwrapResponse<LegalConsentStatus>(
      (await apiClient.post("/v1/legal/consents", input)).data,
    );
  },
};
