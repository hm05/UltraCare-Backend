import {
  organizationSetup,
  getOrganizationInfo,
  updateOrganizationInfo,
  getPricing,
  updatePricing,
  getOrganizationDashboard,
  getReportTemplates,
  upsertReportTemplate,
  listStaff,
  createStaff,
  deleteStaff,
} from "../../controllers/organizationController";
import * as organizationService from "../../services/organizationService";

jest.mock("../../db", () => ({
  getSupabaseAdmin: jest.fn(() => ({})),
}));

jest.mock("../../services/organizationService", () => ({
  organizationSetupService: jest.fn(),
  getOrganizationInfoService: jest.fn(),
  updateOrganizationInfoService: jest.fn(),
  getPricingService: jest.fn(),
  updatePricingService: jest.fn(),
  getOrganizationDashboardService: jest.fn(),
  getReportTemplatesService: jest.fn(),
  upsertReportTemplateService: jest.fn(),
  listStaffService: jest.fn(),
  createStaffService: jest.fn(),
  deleteStaffService: jest.fn(),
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

describe("organizationController", () => {
  beforeEach(() => jest.clearAllMocks());

  it("organizationSetup returns 201", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ organizationName: "UltraCare" });
    (organizationService.organizationSetupService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await organizationSetup(ctx);
    expect(res.status).toBe(201);
  });

  it("organizationSetup returns 400 for invalid payload", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ organizationName: "" });
    const res = await organizationSetup(ctx);
    expect(res.status).toBe(400);
  });

  it("organizationSetup returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await organizationSetup(ctx);
    expect(res.status).toBe(400);
  });

  it("organizationSetup returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ organizationName: "UltraCare" });
    (organizationService.organizationSetupService as jest.Mock).mockResolvedValue({ error: "failed", status: 409 });
    const res = await organizationSetup(ctx);
    expect(res.status).toBe(409);
  });

  it("getOrganizationInfo returns 200", async () => {
    const ctx = makeCtx() as any;
    (organizationService.getOrganizationInfoService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await getOrganizationInfo(ctx);
    expect(res.status).toBe(200);
  });

  it("getOrganizationInfo returns service error status", async () => {
    const ctx = makeCtx() as any;
    (organizationService.getOrganizationInfoService as jest.Mock).mockResolvedValue({ error: "denied", status: 403 });
    const res = await getOrganizationInfo(ctx);
    expect(res.status).toBe(403);
  });

  it("getOrganizationInfo returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    (organizationService.getOrganizationInfoService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await getOrganizationInfo(ctx);
    expect(res.status).toBe(500);
  });

  it("updateOrganizationInfo returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ organizationName: "New" });
    (organizationService.updateOrganizationInfoService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await updateOrganizationInfo(ctx);
    expect(res.status).toBe(200);
  });

  it("updateOrganizationInfo returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ organizationName: "New" });
    (organizationService.updateOrganizationInfoService as jest.Mock).mockResolvedValue({ error: "failed", status: 422 });
    const res = await updateOrganizationInfo(ctx);
    expect(res.status).toBe(422);
  });

  it("updateOrganizationInfo returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ organizationName: "New" });
    (organizationService.updateOrganizationInfoService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await updateOrganizationInfo(ctx);
    expect(res.status).toBe(500);
  });

  it("updateOrganizationInfo returns 200 when json parsing fails and payload falls back", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    (organizationService.updateOrganizationInfoService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await updateOrganizationInfo(ctx);
    expect(res.status).toBe(200);
  });

  it("getPricing returns 200", async () => {
    const ctx = makeCtx() as any;
    (organizationService.getPricingService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await getPricing(ctx);
    expect(res.status).toBe(200);
  });

  it("getPricing returns service error status", async () => {
    const ctx = makeCtx() as any;
    (organizationService.getPricingService as jest.Mock).mockResolvedValue({ error: "failed", status: 500 });
    const res = await getPricing(ctx);
    expect(res.status).toBe(500);
  });

  it("getPricing returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    (organizationService.getPricingService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await getPricing(ctx);
    expect(res.status).toBe(500);
  });

  it("updatePricing returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      xrayPrice: 100,
      ctPrice: 200,
      mriPrice: 300,
      sonographyPrice: 400,
      obsSonographyPrice: 500,
    });
    (organizationService.updatePricingService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await updatePricing(ctx);
    expect(res.status).toBe(200);
  });

  it("updatePricing returns 400 for invalid payload", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ xrayPrice: -1 });
    const res = await updatePricing(ctx);
    expect(res.status).toBe(400);
  });

  it("updatePricing returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      xrayPrice: 100,
      ctPrice: 200,
      mriPrice: 300,
      sonographyPrice: 400,
      obsSonographyPrice: 500,
    });
    (organizationService.updatePricingService as jest.Mock).mockResolvedValue({ error: "failed", status: 500 });
    const res = await updatePricing(ctx);
    expect(res.status).toBe(500);
  });

  it("updatePricing returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await updatePricing(ctx);
    expect(res.status).toBe(400);
  });

  it("updatePricing returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      xrayPrice: 100,
      ctPrice: 200,
      mriPrice: 300,
      sonographyPrice: 400,
      obsSonographyPrice: 500,
    });
    (organizationService.updatePricingService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await updatePricing(ctx);
    expect(res.status).toBe(500);
  });

  it("getOrganizationDashboard returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue({ period: "daily", date: "2024-03-15" });
    (organizationService.getOrganizationDashboardService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await getOrganizationDashboard(ctx);
    expect(res.status).toBe(200);
  });

  it("getOrganizationDashboard uses default period/date", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue({});
    (organizationService.getOrganizationDashboardService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await getOrganizationDashboard(ctx);
    expect(res.status).toBe(200);
  });

  it("getOrganizationDashboard returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue({ period: "daily", date: "2024-03-15" });
    (organizationService.getOrganizationDashboardService as jest.Mock).mockResolvedValue({ error: "failed", status: 500 });
    const res = await getOrganizationDashboard(ctx);
    expect(res.status).toBe(500);
  });

  it("getOrganizationDashboard returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue({ period: "daily", date: "2024-03-15" });
    (organizationService.getOrganizationDashboardService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await getOrganizationDashboard(ctx);
    expect(res.status).toBe(500);
  });

  it("getReportTemplates returns 200", async () => {
    const ctx = makeCtx() as any;
    (organizationService.getReportTemplatesService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await getReportTemplates(ctx);
    expect(res.status).toBe(200);
  });

  it("getReportTemplates returns service error status", async () => {
    const ctx = makeCtx() as any;
    (organizationService.getReportTemplatesService as jest.Mock).mockResolvedValue({ error: "failed", status: 404 });
    const res = await getReportTemplates(ctx);
    expect(res.status).toBe(404);
  });

  it("getReportTemplates returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    (organizationService.getReportTemplatesService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await getReportTemplates(ctx);
    expect(res.status).toBe(500);
  });

  it("upsertReportTemplate returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("xray");
    ctx.req.json.mockResolvedValue({ templateContent: "template" });
    (organizationService.upsertReportTemplateService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await upsertReportTemplate(ctx);
    expect(res.status).toBe(200);
  });

  it("upsertReportTemplate returns 400 when templateContent is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("xray");
    ctx.req.json.mockResolvedValue({});
    const res = await upsertReportTemplate(ctx);
    expect(res.status).toBe(400);
  });

  it("upsertReportTemplate returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("xray");
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await upsertReportTemplate(ctx);
    expect(res.status).toBe(400);
  });

  it("upsertReportTemplate returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("xray");
    ctx.req.json.mockResolvedValue({ templateContent: "template" });
    (organizationService.upsertReportTemplateService as jest.Mock).mockResolvedValue({ error: "failed", status: 403 });
    const res = await upsertReportTemplate(ctx);
    expect(res.status).toBe(403);
  });

  it("upsertReportTemplate falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("xray");
    ctx.req.json.mockResolvedValue({ templateContent: "template" });
    (organizationService.upsertReportTemplateService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await upsertReportTemplate(ctx);
    expect(res.status).toBe(500);
  });

  it("upsertReportTemplate returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("xray");
    ctx.req.json.mockResolvedValue({ templateContent: "template" });
    (organizationService.upsertReportTemplateService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await upsertReportTemplate(ctx);
    expect(res.status).toBe(500);
  });

  it("upsertReportTemplate returns 400 when reportType is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await upsertReportTemplate(ctx);
    expect(res.status).toBe(400);
  });

  it("listStaff returns 200", async () => {
    const ctx = makeCtx() as any;
    (organizationService.listStaffService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await listStaff(ctx);
    expect(res.status).toBe(200);
  });

  it("listStaff returns service error status", async () => {
    const ctx = makeCtx() as any;
    (organizationService.listStaffService as jest.Mock).mockResolvedValue({ error: "failed", status: 401 });
    const res = await listStaff(ctx);
    expect(res.status).toBe(401);
  });

  it("listStaff returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    (organizationService.listStaffService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await listStaff(ctx);
    expect(res.status).toBe(500);
  });

  it("createStaff returns 201", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      username: "staff_1",
      password: "password123",
      firstName: "A",
      lastName: "B",
    });
    (organizationService.createStaffService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await createStaff(ctx);
    expect(res.status).toBe(201);
  });

  it("createStaff returns 400 for invalid payload", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ username: "", password: "123" });
    const res = await createStaff(ctx);
    expect(res.status).toBe(400);
  });

  it("createStaff returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await createStaff(ctx);
    expect(res.status).toBe(400);
  });

  it("createStaff returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      username: "staff_1",
      password: "password123",
      firstName: "A",
      lastName: "B",
    });
    (organizationService.createStaffService as jest.Mock).mockResolvedValue({ error: "failed", status: 409 });
    const res = await createStaff(ctx);
    expect(res.status).toBe(409);
  });

  it("createStaff returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      username: "staff_1",
      password: "password123",
      firstName: "A",
      lastName: "B",
    });
    (organizationService.createStaffService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await createStaff(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteStaff returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("staff-1");
    (organizationService.deleteStaffService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await deleteStaff(ctx);
    expect(res.status).toBe(200);
  });

  it("deleteStaff returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("staff-1");
    (organizationService.deleteStaffService as jest.Mock).mockResolvedValue({ error: "failed", status: 409 });
    const res = await deleteStaff(ctx);
    expect(res.status).toBe(409);
  });

  it("deleteStaff returns 400 when staffId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await deleteStaff(ctx);
    expect(res.status).toBe(400);
  });

  it("deleteStaff returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("staff-1");
    (organizationService.deleteStaffService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await deleteStaff(ctx);
    expect(res.status).toBe(500);
  });

  it("organizationSetup returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ organizationName: "UltraCare" });
    jest.spyOn(organizationService, "organizationSetupService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await organizationSetup(ctx);
    expect(res.status).toBe(500);
  });

  it("organizationSetup falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ organizationName: "UltraCare" });
    (organizationService.organizationSetupService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await organizationSetup(ctx);
    expect(res.status).toBe(500);
  });

  it("getOrganizationInfo falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    (organizationService.getOrganizationInfoService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await getOrganizationInfo(ctx);
    expect(res.status).toBe(500);
  });

  it("updateOrganizationInfo falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ organizationName: "New" });
    (organizationService.updateOrganizationInfoService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await updateOrganizationInfo(ctx);
    expect(res.status).toBe(500);
  });

  it("getPricing falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    (organizationService.getPricingService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await getPricing(ctx);
    expect(res.status).toBe(500);
  });

  it("updatePricing falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      xrayPrice: 100,
      ctPrice: 200,
      mriPrice: 300,
      sonographyPrice: 400,
      obsSonographyPrice: 500,
    });
    (organizationService.updatePricingService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await updatePricing(ctx);
    expect(res.status).toBe(500);
  });

  it("getOrganizationDashboard falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue({ period: "daily", date: "2024-03-15" });
    (organizationService.getOrganizationDashboardService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await getOrganizationDashboard(ctx);
    expect(res.status).toBe(500);
  });

  it("getReportTemplates falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    (organizationService.getReportTemplatesService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await getReportTemplates(ctx);
    expect(res.status).toBe(500);
  });

  it("listStaff falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    (organizationService.listStaffService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await listStaff(ctx);
    expect(res.status).toBe(500);
  });

  it("createStaff falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      username: "staff_1",
      password: "password123",
      firstName: "A",
      lastName: "B",
    });
    (organizationService.createStaffService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await createStaff(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteStaff falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("staff-1");
    (organizationService.deleteStaffService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await deleteStaff(ctx);
    expect(res.status).toBe(500);
  });
});
