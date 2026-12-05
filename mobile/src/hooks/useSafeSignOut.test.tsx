import { act, renderHook } from "@testing-library/react-native";
import { Alert } from "react-native";
import { useSafeSignOut } from "./useSafeSignOut";

const mockSession = { identity: { id: 7, tenantId: "tenant-a" } };
const mockSignOut = jest.fn().mockResolvedValue(undefined);
let mockQueue: Array<{ userId: number; tenantId: string }> = [];
jest.mock("@auth/AuthContext", () => ({
  useAuth: () => ({ session: mockSession, signOut: mockSignOut }),
}));
jest.mock("@stores/offlineQueueStore", () => ({
  useOfflineQueue: { getState: () => ({ queue: mockQueue }) },
}));

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  mockQueue = [];
});

it("asks before removing queued trip updates during sign out", () => {
  mockQueue = [
    { userId: 7, tenantId: "tenant-a" },
    { userId: 7, tenantId: "tenant-a" },
    { userId: 8, tenantId: "tenant-b" },
  ];
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  const { result } = renderHook(() => useSafeSignOut());

  act(() => result.current());

  expect(alert).toHaveBeenCalledWith(
    "Unsent trip updates",
    expect.stringContaining("You have 2 trip updates waiting to sync."),
    expect.arrayContaining([expect.objectContaining({ text: "Cancel" }), expect.objectContaining({ text: "Sign out and remove" })]),
  );
  expect(mockSignOut).not.toHaveBeenCalled();

  const actions = alert.mock.calls[0][2];
  act(() => actions?.find(action => action.text === "Sign out and remove")?.onPress?.());
  expect(mockSignOut).toHaveBeenCalledTimes(1);
});
