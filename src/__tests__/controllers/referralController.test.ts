import {
  registerReferralDoctor,
  listReferralDoctors,
  getReferralReport,
  exportReferralDoctorPDF,
  exportReferralDashboard,
  deleteReferralDoctor,
} from "../../controllers/referralController";
import * as referralService from "../../services/referralService";

jest.mock("../../db", () => ({
  getSupabaseAdmin: jest.fn(() => ({})),
}));

jest.mock("../../services/referralService", () => ({
  registerReferralDoctorService: jest.fn(),
  listReferralDoctorsService: jest.fn(),
  getReferralReportService: jest.fn(),
  exportReferralDoctorPDFService: jest.fn(),
  exportReferralDashboardService: jest.fn(),
  deleteReferralDoctorService: jest.fn(),
}));

const makeCtx = () => ({
  env: {},
  req: {
    json: jest.fn().mockResolvedValue({}),
    query: jest.fn().mockReturnValue({}),
    param: jest.fn(),
  },
  get: jest.fn().mockReturnValue({ id: "user-1" }),
  json: jest.fn().mockImplementation((data, status) => ({ data, status })),
});

describe("referralController", () => {
  beforeEach(() => jest.clearAllMocks());

  it("registerReferralDoctor returns 200/201 success", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ doctorName: "Dr A", hospitalName: "H", referralPercentage: 10 });
    (referralService.registerReferralDoctorService as jest.Mock).mockResolvedValue({ data: {}, status: 201 });
    const res = await registerReferralDoctor(ctx);
    expect(res.status).toBe(201);
  });

  it("registerReferralDoctor returns 400 for invalid payload", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ doctorName: "", referralPercentage: 999 });
    const res = await registerReferralDoctor(ctx);
    expect(res.status).toBe(400);
  });

  it("registerReferralDoctor returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ doctorName: "Dr A", hospitalName: "H", referralPercentage: 10 });
    (referralService.registerReferralDoctorService as jest.Mock).mockResolvedValue({ error: "duplicate", status: 409 });
    const res = await registerReferralDoctor(ctx);
    expect(res.status).toBe(409);
  });

  it("registerReferralDoctor falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ doctorName: "Dr A", hospitalName: "H", referralPercentage: 10 });
    (referralService.registerReferralDoctorService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await registerReferralDoctor(ctx);
    expect(res.status).toBe(500);
  });

  it("listReferralDoctors returns 200", async () => {
    const ctx = makeCtx() as any;
    (referralService.listReferralDoctorsService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await listReferralDoctors(ctx);
    expect(res.status).toBe(200);
  });

  it("listReferralDoctors returns service error status", async () => {
    const ctx = makeCtx() as any;
    (referralService.listReferralDoctorsService as jest.Mock).mockResolvedValue({ error: "failed", status: 500 });
    const res = await listReferralDoctors(ctx);
    expect(res.status).toBe(500);
  });

  it("getReferralReport returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("doc-1");
    ctx.req.query.mockReturnValue({ startDate: "2024-01-01", endDate: "2024-01-31" });
    (referralService.getReferralReportService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await getReferralReport(ctx);
    expect(res.status).toBe(200);
  });

  it("getReferralReport returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("doc-1");
    ctx.req.query.mockReturnValue({ startDate: "2024-01-01", endDate: "2024-01-31" });
    (referralService.getReferralReportService as jest.Mock).mockResolvedValue({ error: "forbidden", status: 403 });
    const res = await getReferralReport(ctx);
    expect(res.status).toBe(403);
  });

  it("getReferralReport returns 400 for invalid date query", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("doc-1");
    ctx.req.query.mockReturnValue({ startDate: "bad", endDate: "bad" });
    const res = await getReferralReport(ctx);
    expect(res.status).toBe(400);
  });

  it("getReferralReport returns 400 if doctorId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue(undefined);
    ctx.req.query.mockReturnValue({ startDate: "2024-01-01", endDate: "2024-01-31" });
    const res = await getReferralReport(ctx);
    expect(res.status).toBe(400);
  });

  it("exportReferralDoctorPDF returns file response", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("doc-1");
    (referralService.exportReferralDoctorPDFService as jest.Mock).mockResolvedValue({
      data: { html: "<html></html>", filename: "r.html" },
    });
    const res = await exportReferralDoctorPDF(ctx);
    expect(res.status).toBe(200);
  });

  it("exportReferralDoctorPDF returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("doc-1");
    (referralService.exportReferralDoctorPDFService as jest.Mock).mockResolvedValue({ error: "failed", status: 500 });
    const res = await exportReferralDoctorPDF(ctx);
    expect(res.status).toBe(500);
  });

  it("exportReferralDoctorPDF returns 400 if doctorId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue(undefined);
    ctx.req.query.mockReturnValue({});
    const res = await exportReferralDoctorPDF(ctx);
    expect(res.status).toBe(400);
  });

  it("exportReferralDashboard returns file response", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue({ format: "pdf" });
    (referralService.exportReferralDashboardService as jest.Mock).mockResolvedValue({
      data: { content: "x", contentType: "text/html", filename: "d.html" },
    });
    const res = await exportReferralDashboard(ctx);
    expect(res.status).toBe(200);
  });

  it("exportReferralDashboard returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue({ format: "pdf" });
    (referralService.exportReferralDashboardService as jest.Mock).mockResolvedValue({ error: "failed", status: 400 });
    const res = await exportReferralDashboard(ctx);
    expect(res.status).toBe(400);
  });

  it("exportReferralDashboard uses default format when query format is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue({});
    (referralService.exportReferralDashboardService as jest.Mock).mockResolvedValue({
      data: { content: "x", contentType: "text/html", filename: "d.html" },
    });
    const res = await exportReferralDashboard(ctx);
    expect(res.status).toBe(200);
  });

  it("deleteReferralDoctor returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("doc-1");
    (referralService.deleteReferralDoctorService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await deleteReferralDoctor(ctx);
    expect(res.status).toBe(200);
  });

  it("deleteReferralDoctor returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("doc-1");
    (referralService.deleteReferralDoctorService as jest.Mock).mockResolvedValue({ error: "blocked", status: 409 });
    const res = await deleteReferralDoctor(ctx);
    expect(res.status).toBe(409);
  });

  it("deleteReferralDoctor returns 400 if doctorId missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await deleteReferralDoctor(ctx);
    expect(res.status).toBe(400);
  });

  it("registerReferralDoctor returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ doctorName: "Dr A", hospitalName: "H", referralPercentage: 10 });
    jest.spyOn(referralService, "registerReferralDoctorService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await registerReferralDoctor(ctx);
    expect(res.status).toBe(500);
  });

  it("listReferralDoctors returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    jest.spyOn(referralService, "listReferralDoctorsService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await listReferralDoctors(ctx);
    expect(res.status).toBe(500);
  });

  it("getReferralReport returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("doc-1");
    ctx.req.query.mockReturnValue({ startDate: "2024-01-01", endDate: "2024-01-31" });
    jest.spyOn(referralService, "getReferralReportService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await getReferralReport(ctx);
    expect(res.status).toBe(500);
  });

  it("exportReferralDoctorPDF returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("doc-1");
    jest.spyOn(referralService, "exportReferralDoctorPDFService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await exportReferralDoctorPDF(ctx);
    expect(res.status).toBe(500);
  });

  it("exportReferralDashboard returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue({ format: "pdf" });
    jest.spyOn(referralService, "exportReferralDashboardService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await exportReferralDashboard(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteReferralDoctor returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("doc-1");
    jest.spyOn(referralService, "deleteReferralDoctorService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await deleteReferralDoctor(ctx);
    expect(res.status).toBe(500);
  });

  it("registerReferralDoctor falls back to OK when success status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ doctorName: "Dr A", hospitalName: "H", referralPercentage: 10 });
    (referralService.registerReferralDoctorService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await registerReferralDoctor(ctx);
    expect(res.status).toBe(200);
  });

  it("registerReferralDoctor handles json parse failure gracefully returning 400", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockRejectedValueOnce(new Error("bad json"));
    const res = await registerReferralDoctor(ctx);
    expect(res.status).toBe(400);
  });

  it("listReferralDoctors falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    (referralService.listReferralDoctorsService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await listReferralDoctors(ctx);
    expect(res.status).toBe(500);
  });

  it("getReferralReport falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("doc-1");
    ctx.req.query.mockReturnValue({ startDate: "2024-01-01", endDate: "2024-01-31" });
    (referralService.getReferralReportService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await getReferralReport(ctx);
    expect(res.status).toBe(500);
  });

  it("exportReferralDoctorPDF falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("doc-1");
    (referralService.exportReferralDoctorPDFService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await exportReferralDoctorPDF(ctx);
    expect(res.status).toBe(500);
  });

  it("exportReferralDashboard falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue({ format: "pdf" });
    (referralService.exportReferralDashboardService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await exportReferralDashboard(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteReferralDoctor falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("doc-1");
    (referralService.deleteReferralDoctorService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await deleteReferralDoctor(ctx);
    expect(res.status).toBe(500);
  });
});

