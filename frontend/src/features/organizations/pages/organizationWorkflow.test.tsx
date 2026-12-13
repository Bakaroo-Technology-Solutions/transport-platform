import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const { searchOrganizations, createOrganization, searchContracts, createContract, searchServiceAreas, createServiceArea, listContacts, showError } = vi.hoisted(() => ({ searchOrganizations: vi.fn(), createOrganization: vi.fn(), searchContracts: vi.fn(), createContract: vi.fn(), searchServiceAreas: vi.fn(), createServiceArea: vi.fn(), listContacts: vi.fn(), showError: vi.fn() }));
vi.mock("../api/organizationsApi", () => ({ organizationsApi: { search: searchOrganizations, create: createOrganization } }));
vi.mock("../api/contractsApi", () => ({ contractsApi: { search: searchContracts, create: createContract } }));
vi.mock("../api/serviceAreasApi", () => ({ serviceAreasApi: { search: searchServiceAreas, create: createServiceArea } }));
vi.mock("../api/organizationContactsApi", () => ({ organizationContactsApi: { list: listContacts } }));
vi.mock("../../../shared/providers/ToastProvider", () => ({ useToast: () => ({ showError, showSuccess: vi.fn() }) }));

import { OrganizationManagementPage } from "./OrganizationManagementPage";
import { ContractManagementPage } from "./ContractManagementPage";
import { ServiceAreaManagementPage } from "./ServiceAreaManagementPage";
import { OrganizationContactsDialog } from "../components/OrganizationContactsDialog";
import type { OrganizationResponse } from "../../../shared/api/generated/contracts";

describe("organization administration workflows", () => {
  it("renders an empty organization list with a create action", async () => {
    searchOrganizations.mockResolvedValue({ items: [], totalElements: 0 });
    render(<OrganizationManagementPage />);
    expect(await screen.findByText("No organizations found")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add organization" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("creates an organization only after the API confirms the new record", async () => {
    searchOrganizations.mockResolvedValue({ items: [], totalElements: 0 });
    createOrganization.mockResolvedValue({ id: 12, name: "North School", status: "PENDING" });
    render(<OrganizationManagementPage />);
    await screen.findByText("No organizations found");
    fireEvent.click(screen.getByRole("button", { name: "Add organization" }));
    fireEvent.change(within(screen.getByRole("dialog")).getByRole("textbox", { name: /Name/ }), { target: { value: "  North School  " } });
    fireEvent.click(screen.getByRole("button", { name: "Create organization" }));
    await waitFor(() => expect(createOrganization).toHaveBeenCalledWith(expect.objectContaining({ name: "North School", organizationType: "OTHER" })));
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

  it("blocks service areas missing the required location for the selected coverage type", async () => {
    searchServiceAreas.mockResolvedValue({ items: [], totalElements: 0 });
    render(<ServiceAreaManagementPage />);
    await screen.findByText("No service areas found");
    fireEvent.click(screen.getByRole("button", { name: "Add service area" }));
    fireEvent.change(within(screen.getByRole("dialog")).getByRole("textbox", { name: /Name/ }), { target: { value: "Central" } });
    fireEvent.click(screen.getByRole("button", { name: "Create service area" }));
    expect(createServiceArea).not.toHaveBeenCalled();
    expect(showError).toHaveBeenCalledWith(expect.any(Error), "Add a city for this coverage type.");
  });

  it("does not offer inactive contacts as primary", async () => {
    listContacts.mockResolvedValue([{ id: 5, firstName: "Inactive", lastName: "Contact", primary: false, status: "INACTIVE" }]);
    render(<OrganizationContactsDialog organization={{ id: 3, name: "North School" } as OrganizationResponse} open onClose={vi.fn()} />);
    expect(await screen.findByText("Inactive Contact")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Make primary" })).toBeNull();
    expect(screen.getByRole("button", { name: "Activate" })).toBeTruthy();
  });
});
