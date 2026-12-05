import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PlatformLegalDocumentsPage } from "./PlatformLegalDocumentsPage";
import { legalApi, type LegalDocumentAdmin } from "../api/legalApi";

vi.mock("../api/legalApi", () => ({
  legalApi: {
    adminDocuments: vi.fn(),
    saveDraft: vi.fn(),
    publish: vi.fn(),
  },
}));

const initialDocument: LegalDocumentAdmin = {
  id: "PRIVACY_POLICY",
  version: "6",
  title: "Privacy Policy",
  effectiveDate: "2027-01-01",
  draft: false,
  draftNotice: null,
  sections: [{ heading: "Information", paragraphs: ["Existing text"] }],
  draftRevision: 2,
  publishedRevision: 1,
  hasSavedDraft: true,
  hasUnpublishedChanges: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(legalApi.adminDocuments).mockResolvedValue([initialDocument]);
  vi.mocked(legalApi.saveDraft).mockResolvedValue({
    ...initialDocument,
    title: "Updated Privacy Policy",
    sections: [{ heading: "Information", paragraphs: ["Updated text"] }],
    draftRevision: 3,
  });
  vi.mocked(legalApi.publish).mockResolvedValue({
    ...initialDocument,
    version: "7",
    draftRevision: 3,
    publishedRevision: 3,
    hasUnpublishedChanges: false,
  });
});

afterEach(cleanup);

it("saves structured edits and confirms publishing a new version", async () => {
  render(<PlatformLegalDocumentsPage />);

  const textboxes = await screen.findAllByRole("textbox");
  fireEvent.change(textboxes[0], {
    target: { value: "Updated Privacy Policy" },
  });
  fireEvent.change(textboxes[3], {
    target: { value: "Updated text" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

  await waitFor(() =>
    expect(legalApi.saveDraft).toHaveBeenCalledWith(
      initialDocument,
      expect.objectContaining({
        title: "Updated Privacy Policy",
        sections: [{ heading: "Information", paragraphs: ["Updated text"] }],
      }),
    ),
  );

  fireEvent.click(screen.getByRole("button", { name: "Publish new version" }));
  expect(
    await screen.findByText(/All users will need to review and accept the new version/),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Publish document" }));

  await waitFor(() => expect(legalApi.publish).toHaveBeenCalled());
});
