import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LoginPage } from "./LoginPage";

const { signIn } = vi.hoisted(() => ({ signIn: vi.fn() }));

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ signIn }),
}));
vi.mock("../../../shared/providers/ToastProvider", () => ({
  useToast: () => ({ showSuccess: vi.fn() }),
}));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

function renderLogin() {
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  );
}

function enterCredentials() {
  fireEvent.change(screen.getByLabelText(/^Email address/), {
    target: { value: "driver@example.test" },
  });
  fireEvent.change(screen.getByLabelText(/^Password/), {
    target: { value: "correct-password" },
  });
}

it("shows the MFA code field only after the backend confirms MFA is enabled", async () => {
  signIn.mockRejectedValueOnce({
    response: {
      status: 401,
      data: { error: { details: { authAction: "MFA_REQUIRED" } } },
    },
  });
  renderLogin();

  expect(screen.queryByLabelText("Authenticator or recovery code")).toBeNull();
  enterCredentials();
  fireEvent.click(screen.getByRole("button", { name: "Sign in to workspace" }));

  await screen.findByLabelText("Authenticator or recovery code");
});

it("does not show an MFA field for accounts that sign in without MFA", async () => {
  signIn.mockResolvedValueOnce({
    accessToken: "access",
    tokenType: "Bearer",
    expiresInSeconds: 900,
    identity: { id: 1, tenantId: "tenant-a", roles: ["ROLE_TENANT_ADMIN"] },
  });
  renderLogin();
  enterCredentials();

  fireEvent.click(screen.getByRole("button", { name: "Sign in to workspace" }));

  await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1));
  expect(signIn).toHaveBeenCalledWith({
    email: "driver@example.test",
    password: "correct-password",
    mfaCode: undefined,
  });
  expect(screen.queryByLabelText("Authenticator or recovery code")).toBeNull();
});
