import { beforeEach, describe, expect, it, vi } from "vitest";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("../../../shared/api/client", () => ({
  apiClient: { get },
  unwrapResponse: (response: { data: unknown }) => response.data,
}));

import { ridersApi } from "./ridersApi";

describe("ridersApi.getById", () => {
  beforeEach(() => get.mockReset());

  it("forwards the route lifecycle abort signal to the request", async () => {
    const signal = new AbortController().signal;
    const rider = { id: 12, firstName: "Test" };
    get.mockResolvedValue({ data: { success: true, data: rider } });

    await expect(ridersApi.getById(12, signal)).resolves.toEqual(rider);
    expect(get).toHaveBeenCalledWith("/company/riders/12", { signal });
  });
});
