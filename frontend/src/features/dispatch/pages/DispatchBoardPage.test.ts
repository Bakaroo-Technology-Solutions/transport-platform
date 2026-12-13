import { describe, expect, it } from "vitest";
import { isFreshLocation, parseDispatchFilters } from "./DispatchBoardPage";

describe("parseDispatchFilters", () => {
  it("restores the full dispatch view from the URL", () => {
    const filters = parseDispatchFilters(new URLSearchParams(
      "keyword=Jordan&view=UNASSIGNED&status=SCHEDULED&serviceType=STUDENT&driverId=12&vehicleId=34&organizationId=56&fromDate=2026-12-01&toDate=2026-12-31&page=3&size=25&sortBy=scheduledPickupAt&sortDirection=DESC",
    ), "America/New_York");

    expect(filters).toMatchObject({
      keyword: "Jordan",
      view: "UNASSIGNED",
      status: "SCHEDULED",
      serviceType: "STUDENT",
      driverId: 12,
      vehicleId: 34,
      organizationId: 56,
      fromDate: "2026-12-01",
      toDate: "2026-12-31",
      page: 3,
      size: 25,
      sortDirection: "DESC",
    });
  });

  it("uses safe defaults for malformed identifiers and pagination", () => {
    const filters = parseDispatchFilters(new URLSearchParams(
      "driverId=Infinity&page=-1&size=0&view=UNKNOWN&sortDirection=SIDEWAYS",
    ));

    expect(filters.driverId).toBeNull();
    expect(filters.page).toBe(0);
    expect(filters.size).toBe(10);
    expect(filters.view).toBe("ALL");
    expect(filters.sortDirection).toBe("ASC");
  });

  it("marks old, future and invalid location timestamps stale", () => {
    const now = Date.parse("2026-12-12T12:00:00Z");
    expect(isFreshLocation("2026-12-12T11:59:00Z", now)).toBe(true);
    expect(isFreshLocation("2026-12-12T11:57:59Z", now)).toBe(false);
    expect(isFreshLocation("2026-12-12T12:00:01Z", now)).toBe(false);
    expect(isFreshLocation("invalid", now)).toBe(false);
  });
});
