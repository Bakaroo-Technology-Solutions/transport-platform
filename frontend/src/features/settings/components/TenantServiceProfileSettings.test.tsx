import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TenantServiceProfileSettings } from "./TenantServiceProfileSettings";

const mocks = vi.hoisted(() => ({
  getConfiguration: vi.fn(),
  updateConfiguration: vi.fn(),
  reloadCapabilities: vi.fn(),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("../api/settingsApi", () => ({
  settingsApi: {
    getTenantServiceConfiguration: mocks.getConfiguration,
    updateTenantServiceConfiguration: mocks.updateConfiguration,
  },
}));

vi.mock("../../../shared/providers/ToastProvider", () => ({
  useToast: () => ({ showError: mocks.showError, showSuccess: mocks.showSuccess }),
}));

vi.mock("../../runtime/context/RuntimeCapabilitiesContext", () => ({
  useRuntimeCapabilities: () => ({ reloadCapabilities: mocks.reloadCapabilities }),
}));

describe("TenantServiceProfileSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getConfiguration.mockResolvedValue({});
    mocks.updateConfiguration.mockResolvedValue({});
    mocks.reloadCapabilities.mockResolvedValue(undefined);
  });

  it("reloads runtime capabilities after saving tenant service settings", async () => {
    render(<TenantServiceProfileSettings />);

    const saveButton = await screen.findByRole("button", { name: "Save service profile" });
    await waitFor(() => expect(saveButton.hasAttribute("disabled")).toBe(false));
    fireEvent.click(saveButton);

    await waitFor(() => expect(mocks.reloadCapabilities).toHaveBeenCalledOnce());
    expect(mocks.updateConfiguration).toHaveBeenCalledOnce();
  });
});
