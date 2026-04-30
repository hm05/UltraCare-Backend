import {
  organizationSetup,
  getOrganizationInfo,
  updateOrganizationInfo,
  getPricing,
  updatePricing,
  getOrganizationDashboard,
  getReportTemplates,
  upsertReportTemplate,
  listUsers,
  createUser,
  deleteUser,
} from "../../controllers/organizationController";
import * as organizationService from "../../services/organizationService";


jest.mock("../../services/organizationService", () => ({
  organizationSetupService: jest.fn(),
  getOrganizationInfoService: jest.fn(),
  updateOrganizationInfoService: jest.fn(),
  getPricingService: jest.fn(),
  updatePricingService: jest.fn(),
  getOrganizationDashboardService: jest.fn(),
  getReportTemplatesService: jest.fn(),
  upsertReportTemplateService: jest.fn(),
  listUserService: jest.fn(),
  createUserService: jest.fn(),
  deleteUserService: jest.fn(),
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

  it("listUsers returns 200", async () => {
    const ctx = makeCtx() as any;
    (organizationService.listUserService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await listUsers(ctx);
    expect(res.status).toBe(200);
  });

  it("listUsers returns service error status", async () => {
    const ctx = makeCtx() as any;
    (organizationService.listUserService as jest.Mock).mockResolvedValue({ error: "failed", status: 401 });
    const res = await listUsers(ctx);
    expect(res.status).toBe(401);
  });

  it("listUsers returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    (organizationService.listUserService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await listUsers(ctx);
    expect(res.status).toBe(500);
  });

  it("createUser returns 201", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      username: "staff_1",
      password: "password123",
    });
    (organizationService.createUserService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await createUser(ctx);
    expect(res.status).toBe(201);
  });

  it("createUser returns 400 for invalid payload", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ username: "", password: "123" });
    const res = await createUser(ctx);
    expect(res.status).toBe(400);
  });

  it("createUser returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await createUser(ctx);
    expect(res.status).toBe(400);
  });

  it("createUser returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      username: "staff_1",
      password: "password123",
    });
    (organizationService.createUserService as jest.Mock).mockResolvedValue({ error: "failed", status: 409 });
    const res = await createUser(ctx);
    expect(res.status).toBe(409);
  });

  it("createUser returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      username: "staff_1",
      password: "password123",
    });
    (organizationService.createUserService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await createUser(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteUser returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("staff-1");
    (organizationService.deleteUserService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await deleteUser(ctx);
    expect(res.status).toBe(200);
  });

  it("deleteUser returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("staff-1");
    (organizationService.deleteUserService as jest.Mock).mockResolvedValue({ error: "failed", status: 409 });
    const res = await deleteUser(ctx);
    expect(res.status).toBe(409);
  });

  it("deleteUser returns 400 when userId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await deleteUser(ctx);
    expect(res.status).toBe(400);
  });

  it("deleteUser returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("staff-1");
    (organizationService.deleteUserService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await deleteUser(ctx);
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

  it("listUsers falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    (organizationService.listUserService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await listUsers(ctx);
    expect(res.status).toBe(500);
  });

  it("createUser falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      username: "staff_1",
      password: "password123",
    });
    (organizationService.createUserService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await createUser(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteUser falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("staff-1");
    (organizationService.deleteUserService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await deleteUser(ctx);
    expect(res.status).toBe(500);
  });
});
