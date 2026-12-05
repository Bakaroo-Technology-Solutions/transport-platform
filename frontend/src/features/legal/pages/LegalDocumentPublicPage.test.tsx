import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { legalApi } from "../api/legalApi";
import { LegalDocumentPublicPage } from "./LegalDocumentPublicPage";

vi.mock("../api/legalApi", () => ({
  legalApi: { currentDocuments: vi.fn() },
}));

beforeEach(() => {
  vi.mocked(legalApi.currentDocuments).mockResolvedValue([
    { id: "PRIVACY_POLICY", title: "Privacy policy", version: "privacy-1", effectiveDate: "2027-01-01", draft: false, draftNotice: null, sections: [] },
    { id: "TERMS_OF_USE", title: "Terms of use", version: "terms-1", effectiveDate: "2027-01-01", draft: false, draftNotice: null, sections: [] },
  ]);
});
afterEach(cleanup);

it("selects the terms document when the public URL has trailing slashes", async () => {
  render(
    <MemoryRouter initialEntries={["/terms-of-use///"]}>
      <Routes>
        <Route path="*" element={<LegalDocumentPublicPage />} />
      </Routes>
    </MemoryRouter>,
  );

  expect(await screen.findByText("Terms of use")).toBeTruthy();
  expect(screen.queryByText("Privacy policy")).toBeNull();
});
