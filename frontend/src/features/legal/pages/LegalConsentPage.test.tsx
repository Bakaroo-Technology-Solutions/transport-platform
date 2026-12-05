import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LegalConsentPage } from "./LegalConsentPage";
import { legalApi } from "../api/legalApi";

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock("../../auth/context/AuthContext", () => ({ useAuth }));
vi.mock("../api/legalApi", () => ({
  legalApi: {
    currentDocuments: vi.fn(),
    acceptCurrentDocuments: vi.fn(),
  },
}));

const documents = [
  {
    id: "PRIVACY_POLICY" as const,
    version: "privacy-1",
    title: "Privacy Policy",
    effectiveDate: "Pending counsel review",
    draft: true,
    draftNotice: "Draft for legal review.",
    sections: [{ heading: "Information", paragraphs: ["Policy details."] }],
  },
  {
    id: "TERMS_OF_USE" as const,
    version: "terms-1",
    title: "Terms of Use",
    effectiveDate: "Pending counsel review",
    draft: true,
    draftNotice: "Draft for legal review.",
    sections: [{ heading: "Use", paragraphs: ["Terms details."] }],
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(legalApi.currentDocuments).mockResolvedValue(documents);
  vi.mocked(legalApi.acceptCurrentDocuments).mockResolvedValue({
    privacyVersion: "privacy-1",
    termsVersion: "terms-1",
    privacyAccepted: true,
    termsAccepted: true,
    required: false,
  });
  useAuth.mockReturnValue({
    getDefaultRoute: () => "/company",
    legalConsentError: false,
    legalConsentStatus: {
      privacyVersion: "privacy-1",
      termsVersion: "terms-1",
      privacyAccepted: false,
      termsAccepted: false,
      required: true,
    },
    refreshLegalConsent: vi.fn().mockResolvedValue({
      privacyVersion: "privacy-1",
      termsVersion: "terms-1",
      privacyAccepted: true,
      termsAccepted: true,
      required: false,
    }),
    signOut: vi.fn(),
  });
});

afterEach(cleanup);

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/account/legal-consent"]}>
      <Routes>
        <Route path="/account/legal-consent" element={<LegalConsentPage />} />
        <Route path="/company" element={<div>Workspace</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

it("requires separate acceptance of both current documents", async () => {
  renderPage();
  const acceptButton = await screen.findByRole("button", { name: "Accept both and continue" });

  expect((acceptButton as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByLabelText("I have read and agree to the Privacy Policy."));
  expect((acceptButton as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByLabelText("I have read and agree to the Terms of Use."));
  expect((acceptButton as HTMLButtonElement).disabled).toBe(false);
});

it("submits both exact document versions before returning to the workspace", async () => {
  renderPage();
  fireEvent.click(await screen.findByLabelText("I have read and agree to the Privacy Policy."));
  fireEvent.click(screen.getByLabelText("I have read and agree to the Terms of Use."));
  fireEvent.click(screen.getByRole("button", { name: "Accept both and continue" }));

  await screen.findByText("Workspace");
  await waitFor(() => expect(legalApi.acceptCurrentDocuments).toHaveBeenCalledWith({
    privacyVersion: "privacy-1",
    termsVersion: "terms-1",
    privacyAccepted: true,
    termsAccepted: true,
  }));
});

it("keeps the acceptance-save error visible after reloading the documents", async () => {
  vi.mocked(legalApi.acceptCurrentDocuments).mockRejectedValueOnce(new Error("Consent save failed."));
  renderPage();
  fireEvent.click(await screen.findByLabelText("I have read and agree to the Privacy Policy."));
  fireEvent.click(screen.getByLabelText("I have read and agree to the Terms of Use."));
  fireEvent.click(screen.getByRole("button", { name: "Accept both and continue" }));

  expect(await screen.findByText("Your acceptance could not be saved. Please try again.")).toBeTruthy();
  expect(legalApi.currentDocuments).toHaveBeenCalledTimes(2);
});
