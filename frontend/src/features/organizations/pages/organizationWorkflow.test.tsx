import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const { searchOrganizations, searchContracts, searchServiceAreas } = vi.hoisted(() => ({ searchOrganizations: vi.fn(), searchContracts: vi.fn(), searchServiceAreas: vi.fn() }));
vi.mock("../api/organizationsApi", () => ({ organizationsApi: { search: searchOrganizations } }));
vi.mock("../api/contractsApi", () => ({ contractsApi: { search: searchContracts } }));
vi.mock("../api/serviceAreasApi", () => ({ serviceAreasApi: { search: searchServiceAreas } }));
vi.mock("../api/organizationContactsApi", () => ({ organizationContactsApi: { list: vi.fn().mockResolvedValue([]) } }));
vi.mock("../../../shared/providers/ToastProvider", () => ({ useToast: () => ({ showError: vi.fn(), showSuccess: vi.fn() }) }));

import { OrganizationManagementPage } from "./OrganizationManagementPage";
import { ContractManagementPage } from "./ContractManagementPage";
import { ServiceAreaManagementPage } from "./ServiceAreaManagementPage";

describe("organization administration workflows", () => {
  it("renders an empty organization list with a create action", async () => {
    searchOrganizations.mockResolvedValue({ items: [], totalElements: 0 });
    render(<OrganizationManagementPage />);
    expect(await screen.findByText("No organizations found")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add organization" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("renders contract filters and create flow", async () => {
    searchContracts.mockResolvedValue({ items: [], totalElements: 0 });
    render(<ContractManagementPage />);
    expect(await screen.findByText("No contracts found")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add contract" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("renders service area list and create flow", async () => {
    searchServiceAreas.mockResolvedValue({ items: [], totalElements: 0 });
    render(<ServiceAreaManagementPage />);
    expect(await screen.findByText("No service areas found")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add service area" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});
