import { getDoctorDashboard, getStaffDashboard } from "../../controllers/dashboardController";
import * as dashboardService from "../../services/dashboardService";

jest.mock("../../db", () => ({
  getSupabase: jest.fn(() => ({})),
}));

jest.mock("../../services/dashboardService", () => ({
  getDoctorDashboardService: jest.fn(),
  getStaffDashboardService: jest.fn(),
}));

const makeCtx = () => ({
  env: {},
  get: jest.fn().mockReturnValue({ id: "user-1" }),
  json: jest.fn().mockImplementation((data, status) => ({ data, status })),
});

describe("dashboardController", () => {
  beforeEach(() => jest.clearAllMocks());

  it("getDoctorDashboard returns 200", async () => {
    const ctx = makeCtx() as any;
    (dashboardService.getDoctorDashboardService as jest.Mock).mockResolvedValue({ data: {} });

    const res = await getDoctorDashboard(ctx);
    expect(res.status).toBe(200);
  });

  it("getDoctorDashboard returns service error status", async () => {
    const ctx = makeCtx() as any;
    (dashboardService.getDoctorDashboardService as jest.Mock).mockResolvedValue({ error: "failed", status: 503 });

    const res = await getDoctorDashboard(ctx);
    expect(res.status).toBe(503);
  });

  it("getDoctorDashboard falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    (dashboardService.getDoctorDashboardService as jest.Mock).mockResolvedValue({ error: "failed" });

    const res = await getDoctorDashboard(ctx);
    expect(res.status).toBe(500);
  });

  it("getDoctorDashboard returns 500 on thrown error", async () => {
    const ctx = makeCtx() as any;
    (dashboardService.getDoctorDashboardService as jest.Mock).mockRejectedValue(new Error("boom"));

    const res = await getDoctorDashboard(ctx);
    expect(res.status).toBe(500);
  });

  it("getStaffDashboard returns 200", async () => {
    const ctx = makeCtx() as any;
    (dashboardService.getStaffDashboardService as jest.Mock).mockResolvedValue({ data: {} });

    const res = await getStaffDashboard(ctx);
    expect(res.status).toBe(200);
  });

  it("getStaffDashboard returns service error status", async () => {
    const ctx = makeCtx() as any;
    (dashboardService.getStaffDashboardService as jest.Mock).mockResolvedValue({ error: "failed", status: 400 });

    const res = await getStaffDashboard(ctx);
    expect(res.status).toBe(400);
  });

  it("getStaffDashboard falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    (dashboardService.getStaffDashboardService as jest.Mock).mockResolvedValue({ error: "failed" });

    const res = await getStaffDashboard(ctx);
    expect(res.status).toBe(500);
  });

  it("getStaffDashboard returns 500 on thrown error", async () => {
    const ctx = makeCtx() as any;
    (dashboardService.getStaffDashboardService as jest.Mock).mockRejectedValue(new Error("boom"));

    const res = await getStaffDashboard(ctx);
    expect(res.status).toBe(500);
  });
});
