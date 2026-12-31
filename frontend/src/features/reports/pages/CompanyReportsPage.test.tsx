import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { CompanyReportsPage } from "./CompanyReportsPage";
import { reportsApi } from "../api/reportsApi";

const toastMocks = vi.hoisted(() => ({ showError: vi.fn(), showSuccess: vi.fn() }));
const authState = vi.hoisted(() => ({
  id: 1,
  tenantId: "tenant-a",
  effectivePermissions: ["REPORT_VIEW", "DRIVER_VIEW", "VEHICLE_VIEW", "REPORT_EXPORT"],
}));
vi.mock("../../auth/context/AuthContext", () => ({
  useAuth: () => ({ session: { identity: authState } }),
}));
vi.mock("../api/reportsApi", () => ({
  reportsApi: {
    listDefinitions: vi.fn(), getDriverReport: vi.fn(), getVehicleReport: vi.fn(),
    getRiderReport: vi.fn(), getRideReport: vi.fn(), getRouteReport: vi.fn(),
    getInvoiceReport: vi.fn(), getPaymentReport: vi.fn(), getComplianceReport: vi.fn(),
    getIncidentReport: vi.fn(), startExport: vi.fn(), exportStatus: vi.fn(),
    cancelExport: vi.fn(), downloadExport: vi.fn(),
  },
  reportTypeOptions: ["DRIVER", "VEHICLE"],
}));
vi.mock("../../../shared/providers/ToastProvider", () => ({
  useToast: () => toastMocks,
}));

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  authState.id = 1;
  authState.tenantId = "tenant-a";
  authState.effectivePermissions = ["REPORT_VIEW", "DRIVER_VIEW", "VEHICLE_VIEW", "REPORT_EXPORT"];
  vi.clearAllMocks();
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function report(reportType: "DRIVER" | "VEHICLE", code: string) {
  return {
    reportType, title: `${reportType} result`, generatedAt: "2026-12-12T12:00:00Z",
    exportFormats: ["CSV"], summary: [], rowCount: 1,
    rows: [{ driverCode: code, vehicleCode: code }],
  };
}

it("keeps the latest selected report when an earlier request resolves later", async () => {
  authState.effectivePermissions = ["REPORT_VIEW", "DRIVER_VIEW", "VEHICLE_VIEW"];
  const driver = deferred<ReturnType<typeof report>>();
  const vehicle = deferred<ReturnType<typeof report>>();
  vi.mocked(reportsApi.listDefinitions).mockResolvedValue([
    { reportType: "DRIVER", title: "Drivers", description: "Driver data", supportedFilters: [], exportFormats: ["CSV"] },
    { reportType: "VEHICLE", title: "Vehicles", description: "Vehicle data", supportedFilters: [], exportFormats: ["CSV"] },
  ] as never);
  vi.mocked(reportsApi.getDriverReport).mockReturnValue(driver.promise as never);
  vi.mocked(reportsApi.getVehicleReport).mockReturnValue(vehicle.promise as never);

  render(<MemoryRouter><CompanyReportsPage /></MemoryRouter>);
  await waitFor(() => expect(reportsApi.getDriverReport).toHaveBeenCalledTimes(1));
  fireEvent.click(await screen.findByRole("button", { name: "Vehicles" }));
  await waitFor(() => expect(reportsApi.getVehicleReport).toHaveBeenCalledTimes(1));

  await act(async () => vehicle.resolve(report("VEHICLE", "newest-vehicle")));
  await screen.findByText("newest-vehicle");
  await act(async () => driver.resolve(report("DRIVER", "stale-driver")));

  await waitFor(() => expect(screen.getByText("newest-vehicle")).toBeTruthy());
  expect(screen.queryByText("stale-driver")).toBeNull();
});

it("does not show a prior user's persisted export after the signed-in user changes", async () => {
  authState.effectivePermissions = ["REPORT_VIEW", "REPORT_EXPORT"];
  sessionStorage.setItem("report-export:tenant-a:1", JSON.stringify({
    id: "export-a", status: "COMPLETED", progress: 100, error: null,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  }));
  vi.mocked(reportsApi.listDefinitions).mockResolvedValue([]);
  const view = render(<MemoryRouter><CompanyReportsPage /></MemoryRouter>);
  expect(await screen.findByText(/Export: COMPLETED/)).toBeTruthy();

  authState.id = 2;
  view.rerender(<MemoryRouter><CompanyReportsPage /></MemoryRouter>);

  await waitFor(() => expect(screen.queryByText(/Export: COMPLETED/)).toBeNull());
});

it("does not call report APIs without report-view permission", async () => {
  authState.effectivePermissions = ["DRIVER_VIEW"];
  render(<MemoryRouter><CompanyReportsPage /></MemoryRouter>);
  await waitFor(() => expect(reportsApi.listDefinitions).not.toHaveBeenCalled());
  expect(reportsApi.getDriverReport).not.toHaveBeenCalled();
});

it("keeps exports hidden without report-export permission", async () => {
  authState.effectivePermissions = ["REPORT_VIEW", "DRIVER_VIEW"];
  vi.mocked(reportsApi.listDefinitions).mockResolvedValue([
    { reportType: "DRIVER", title: "Drivers", description: "Driver data", supportedFilters: [], exportFormats: ["CSV"] },
  ] as never);
  vi.mocked(reportsApi.getDriverReport).mockResolvedValue(report("DRIVER", "DRV-1") as never);
  render(<MemoryRouter><CompanyReportsPage /></MemoryRouter>);
  await waitFor(() => expect(reportsApi.getDriverReport).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("button", { name: "Prepare full date-range CSV" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Export displayed rows" })).toBeNull();
  expect(reportsApi.startExport).not.toHaveBeenCalled();
});
