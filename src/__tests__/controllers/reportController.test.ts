import {
  listReports,
  getReport,
  createReport,
  updateReport,
  updateReportStatus,
  addReportImage,
  updateReportImage,
  deleteReportImage,
  reorderReportImages,
} from "../../controllers/reportController";
import * as reportService from "../../services/reportService";

jest.mock("../../db", () => ({
  getSupabaseAdmin: jest.fn(() => ({})),
}));

jest.mock("../../services/reportService", () => ({
  listReportsService: jest.fn(),
  getReportService: jest.fn(),
  createReportService: jest.fn(),
  updateReportService: jest.fn(),
  updateReportStatusService: jest.fn(),
  addReportImageService: jest.fn(),
  updateReportImageService: jest.fn(),
  deleteReportImageService: jest.fn(),
  reorderReportImagesService: jest.fn(),
}));

const makeCtx = () => ({
  env: {},
  req: {
    json: jest.fn().mockResolvedValue({}),
    param: jest.fn(),
  },
  get: jest.fn().mockReturnValue({ id: "user-1" }),
  json: jest.fn().mockImplementation((data, status) => ({ data, status })),
});

describe("reportController", () => {
  beforeEach(() => jest.clearAllMocks());

  it("listReports returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    (reportService.listReportsService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await listReports(ctx);
    expect(res.status).toBe(200);
  });

  it("listReports returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    (reportService.listReportsService as jest.Mock).mockResolvedValue({ error: "failed", status: 404 });
    const res = await listReports(ctx);
    expect(res.status).toBe(404);
  });

  it("getReport returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportService.getReportService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await getReport(ctx);
    expect(res.status).toBe(200);
  });

  it("getReport returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportService.getReportService as jest.Mock).mockResolvedValue({ error: "failed", status: 403 });
    const res = await getReport(ctx);
    expect(res.status).toBe(403);
  });

  it("getReport returns 400 when ids are missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await getReport(ctx);
    expect(res.status).toBe(400);
  });

  it("createReport returns 201", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ type: "X-Ray", status: "draft" });
    (reportService.createReportService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await createReport(ctx);
    expect(res.status).toBe(201);
  });

  it("createReport returns 400 when caseId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await createReport(ctx);
    expect(res.status).toBe(400);
  });

  it("createReport returns 400 for invalid payload", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ type: "Unknown" });
    const res = await createReport(ctx);
    expect(res.status).toBe(400);
  });

  it("createReport returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await createReport(ctx);
    expect(res.status).toBe(400);
  });

  it("createReport returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ type: "X-Ray", status: "draft" });
    (reportService.createReportService as jest.Mock).mockResolvedValue({ error: "failed", status: 422 });
    const res = await createReport(ctx);
    expect(res.status).toBe(422);
  });

  it("updateReport returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ content: "updated" });
    (reportService.updateReportService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await updateReport(ctx);
    expect(res.status).toBe(200);
  });

  it("updateReport returns 400 when ids are missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await updateReport(ctx);
    expect(res.status).toBe(400);
  });

  it("updateReport returns 200 when json parsing fails and payload falls back", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    (reportService.updateReportService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await updateReport(ctx);
    expect(res.status).toBe(200);
  });

  it("updateReport returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ content: "updated" });
    (reportService.updateReportService as jest.Mock).mockResolvedValue({ error: "failed", status: 409 });
    const res = await updateReport(ctx);
    expect(res.status).toBe(409);
  });

  it("updateReportStatus returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ status: "signed" });
    (reportService.updateReportStatusService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await updateReportStatus(ctx);
    expect(res.status).toBe(200);
  });

  it("updateReportStatus returns 400 when ids are missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await updateReportStatus(ctx);
    expect(res.status).toBe(400);
  });

  it("updateReportStatus returns 400 for invalid status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ status: "invalid" });
    const res = await updateReportStatus(ctx);
    expect(res.status).toBe(400);
  });

  it("updateReportStatus returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await updateReportStatus(ctx);
    expect(res.status).toBe(400);
  });

  it("updateReportStatus returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ status: "signed" });
    (reportService.updateReportStatusService as jest.Mock).mockResolvedValue({ error: "failed", status: 500 });
    const res = await updateReportStatus(ctx);
    expect(res.status).toBe(500);
  });

  it("addReportImage returns 201", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("rep-1");
    ctx.req.json.mockResolvedValue({ imageUrl: "https://example.com/x.png", isKeyImage: false });
    (reportService.addReportImageService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await addReportImage(ctx);
    expect(res.status).toBe(201);
  });

  it("addReportImage returns 400 when reportId missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await addReportImage(ctx);
    expect(res.status).toBe(400);
  });

  it("addReportImage returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("rep-1");
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await addReportImage(ctx);
    expect(res.status).toBe(400);
  });

  it("addReportImage returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("rep-1");
    ctx.req.json.mockResolvedValue({ imageUrl: "https://example.com/x.png", isKeyImage: false });
    (reportService.addReportImageService as jest.Mock).mockResolvedValue({ error: "failed", status: 403 });
    const res = await addReportImage(ctx);
    expect(res.status).toBe(403);
  });

  it("updateReportImage returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "reportId" ? "rep-1" : "img-1"));
    ctx.req.json.mockResolvedValue({ caption: "c" });
    (reportService.updateReportImageService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await updateReportImage(ctx);
    expect(res.status).toBe(200);
  });

  it("updateReportImage returns 400 when ids are missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await updateReportImage(ctx);
    expect(res.status).toBe(400);
  });

  it("updateReportImage returns 200 when json parsing fails and payload falls back", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "reportId" ? "rep-1" : "img-1"));
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    (reportService.updateReportImageService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await updateReportImage(ctx);
    expect(res.status).toBe(200);
  });

  it("updateReportImage returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "reportId" ? "rep-1" : "img-1"));
    ctx.req.json.mockResolvedValue({ caption: "c" });
    (reportService.updateReportImageService as jest.Mock).mockResolvedValue({ error: "failed", status: 404 });
    const res = await updateReportImage(ctx);
    expect(res.status).toBe(404);
  });

  it("deleteReportImage returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "reportId" ? "rep-1" : "img-1"));
    (reportService.deleteReportImageService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await deleteReportImage(ctx);
    expect(res.status).toBe(200);
  });

  it("deleteReportImage returns 400 when ids are missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await deleteReportImage(ctx);
    expect(res.status).toBe(400);
  });

  it("deleteReportImage returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "reportId" ? "rep-1" : "img-1"));
    (reportService.deleteReportImageService as jest.Mock).mockResolvedValue({ error: "failed", status: 409 });
    const res = await deleteReportImage(ctx);
    expect(res.status).toBe(409);
  });

  it("reorderReportImages returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("rep-1");
    ctx.req.json.mockResolvedValue({ imageIds: ["123e4567-e89b-12d3-a456-426614174000"] });
    (reportService.reorderReportImagesService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await reorderReportImages(ctx);
    expect(res.status).toBe(200);
  });

  it("reorderReportImages returns 400 for invalid imageIds", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("rep-1");
    ctx.req.json.mockResolvedValue({ imageIds: ["bad-id"] });
    const res = await reorderReportImages(ctx);
    expect(res.status).toBe(400);
  });

  it("reorderReportImages returns 400 when reportId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await reorderReportImages(ctx);
    expect(res.status).toBe(400);
  });

  it("reorderReportImages returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("rep-1");
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await reorderReportImages(ctx);
    expect(res.status).toBe(400);
  });

  it("reorderReportImages returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("rep-1");
    ctx.req.json.mockResolvedValue({ imageIds: ["123e4567-e89b-12d3-a456-426614174000"] });
    (reportService.reorderReportImagesService as jest.Mock).mockResolvedValue({ error: "failed", status: 503 });
    const res = await reorderReportImages(ctx);
    expect(res.status).toBe(503);
  });

  it("listReports returns 400 if caseId missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await listReports(ctx);
    expect(res.status).toBe(400);
  });

  it("listReports returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    jest.spyOn(reportService, "listReportsService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await listReports(ctx);
    expect(res.status).toBe(500);
  });

  it("getReport returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    jest.spyOn(reportService, "getReportService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await getReport(ctx);
    expect(res.status).toBe(500);
  });

  it("createReport returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ type: "X-Ray", status: "draft" });
    jest.spyOn(reportService, "createReportService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await createReport(ctx);
    expect(res.status).toBe(500);
  });

  it("updateReport returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ content: "updated" });
    jest.spyOn(reportService, "updateReportService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await updateReport(ctx);
    expect(res.status).toBe(500);
  });

  it("updateReportStatus returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ status: "signed" });
    jest.spyOn(reportService, "updateReportStatusService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await updateReportStatus(ctx);
    expect(res.status).toBe(500);
  });

  it("addReportImage returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("rep-1");
    ctx.req.json.mockResolvedValue({ imageUrl: "https://example.com/x.png", isKeyImage: false });
    jest.spyOn(reportService, "addReportImageService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await addReportImage(ctx);
    expect(res.status).toBe(500);
  });

  it("updateReportImage returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "reportId" ? "rep-1" : "img-1"));
    ctx.req.json.mockResolvedValue({ caption: "c" });
    jest.spyOn(reportService, "updateReportImageService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await updateReportImage(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteReportImage returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "reportId" ? "rep-1" : "img-1"));
    jest.spyOn(reportService, "deleteReportImageService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await deleteReportImage(ctx);
    expect(res.status).toBe(500);
  });

  it("reorderReportImages returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("rep-1");
    ctx.req.json.mockResolvedValue({ imageIds: ["123e4567-e89b-12d3-a456-426614174000"] });
    jest.spyOn(reportService, "reorderReportImagesService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await reorderReportImages(ctx);
    expect(res.status).toBe(500);
  });

  it("listReports falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    (reportService.listReportsService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await listReports(ctx);
    expect(res.status).toBe(500);
  });

  it("getReport falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportService.getReportService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await getReport(ctx);
    expect(res.status).toBe(500);
  });

  it("createReport falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ type: "X-Ray", status: "draft" });
    (reportService.createReportService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await createReport(ctx);
    expect(res.status).toBe(500);
  });

  it("updateReport returns 400 for invalid payload", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ content: 99999 });
    const res = await updateReport(ctx);
    expect(res.status).toBe(400);
  });

  it("updateReport falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ content: "updated" });
    (reportService.updateReportService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await updateReport(ctx);
    expect(res.status).toBe(500);
  });

  it("updateReportStatus falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ status: "signed" });
    (reportService.updateReportStatusService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await updateReportStatus(ctx);
    expect(res.status).toBe(500);
  });

  it("addReportImage falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("rep-1");
    ctx.req.json.mockResolvedValue({ imageUrl: "https://example.com/x.png", isKeyImage: false });
    (reportService.addReportImageService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await addReportImage(ctx);
    expect(res.status).toBe(500);
  });

  it("updateReportImage returns 400 for invalid payload", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "reportId" ? "rep-1" : "img-1"));
    ctx.req.json.mockResolvedValue({ displayOrder: -5 });
    const res = await updateReportImage(ctx);
    expect(res.status).toBe(400);
  });

  it("updateReportImage falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "reportId" ? "rep-1" : "img-1"));
    ctx.req.json.mockResolvedValue({ caption: "c" });
    (reportService.updateReportImageService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await updateReportImage(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteReportImage falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "reportId" ? "rep-1" : "img-1"));
    (reportService.deleteReportImageService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await deleteReportImage(ctx);
    expect(res.status).toBe(500);
  });

  it("reorderReportImages falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("rep-1");
    ctx.req.json.mockResolvedValue({ imageIds: ["123e4567-e89b-12d3-a456-426614174000"] });
    (reportService.reorderReportImagesService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await reorderReportImages(ctx);
    expect(res.status).toBe(500);
  });
});
