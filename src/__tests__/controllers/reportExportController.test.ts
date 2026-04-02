import {
  exportReportHtml,
  exportReportMarkdown,
  emailReport,
  printPatientReport,
  updateReportImage,
  updateReportDescription,
  exportFormF,
} from "../../controllers/reportExportController";
import * as reportExportService from "../../services/reportExportService";

jest.mock("../../db", () => ({
  getSupabaseAdmin: jest.fn(() => ({})),
}));

jest.mock("../../services/reportExportService", () => ({
  exportReportHtmlService: jest.fn(),
  exportReportMarkdownService: jest.fn(),
  emailReportService: jest.fn(),
  printPatientReportService: jest.fn(),
  updateReportImageService: jest.fn(),
  updateReportDescriptionService: jest.fn(),
  exportFormFService: jest.fn(),
}));

const makeCtx = () => ({
  env: {},
  req: {
    json: jest.fn().mockResolvedValue({}),
    param: jest.fn(),
  },
  get: jest.fn().mockReturnValue({ id: "user-1", email: "u@example.com" }),
  json: jest.fn().mockImplementation((data, status) => ({ data, status })),
});

describe("reportExportController", () => {
  beforeEach(() => jest.clearAllMocks());

  it("exportReportHtml returns file response", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportExportService.exportReportHtmlService as jest.Mock).mockResolvedValue({ data: { html: "<h1>x</h1>", filename: "x.html" } });
    const res = await exportReportHtml(ctx);
    expect(res.status).toBe(200);
  });

  it("exportReportHtml returns 400 when ids are missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await exportReportHtml(ctx);
    expect(res.status).toBe(400);
  });

  it("exportReportHtml returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportExportService.exportReportHtmlService as jest.Mock).mockResolvedValue({ error: "denied", status: 403 });
    const res = await exportReportHtml(ctx);
    expect(res.status).toBe(403);
  });

  it("exportReportHtml falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportExportService.exportReportHtmlService as jest.Mock).mockResolvedValue({ error: "denied" });
    const res = await exportReportHtml(ctx);
    expect(res.status).toBe(500);
  });

  it("exportReportMarkdown returns file response", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportExportService.exportReportMarkdownService as jest.Mock).mockResolvedValue({ data: { md: "# x", filename: "x.md" } });
    const res = await exportReportMarkdown(ctx);
    expect(res.status).toBe(200);
  });

  it("exportReportMarkdown returns 400 when ids are missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await exportReportMarkdown(ctx);
    expect(res.status).toBe(400);
  });

  it("exportReportMarkdown returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportExportService.exportReportMarkdownService as jest.Mock).mockResolvedValue({ error: "failed", status: 500 });
    const res = await exportReportMarkdown(ctx);
    expect(res.status).toBe(500);
  });

  it("exportReportMarkdown returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportExportService.exportReportMarkdownService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await exportReportMarkdown(ctx);
    expect(res.status).toBe(500);
  });

  it("emailReport returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ email: "to@example.com" });
    (reportExportService.emailReportService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await emailReport(ctx);
    expect(res.status).toBe(200);
  });

  it("emailReport returns 400 when ids are missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await emailReport(ctx);
    expect(res.status).toBe(400);
  });

  it("emailReport returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ email: "to@example.com" });
    (reportExportService.emailReportService as jest.Mock).mockResolvedValue({ error: "blocked", status: 429 });
    const res = await emailReport(ctx);
    expect(res.status).toBe(429);
  });

  it("printPatientReport returns file response", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportExportService.printPatientReportService as jest.Mock).mockResolvedValue({ data: { html: "<h1>x</h1>" } });
    const res = await printPatientReport(ctx);
    expect(res.status).toBe(200);
  });

  it("printPatientReport returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportExportService.printPatientReportService as jest.Mock).mockResolvedValue({ error: "failed", status: 404 });
    const res = await printPatientReport(ctx);
    expect(res.status).toBe(404);
  });

  it("printPatientReport falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportExportService.printPatientReportService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await printPatientReport(ctx);
    expect(res.status).toBe(500);
  });

  it("printPatientReport returns 400 when ids are missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await printPatientReport(ctx);
    expect(res.status).toBe(400);
  });

  it("updateReportImage returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ imageUrl: "https://example.com/x.png" });
    (reportExportService.updateReportImageService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await updateReportImage(ctx);
    expect(res.status).toBe(200);
  });

  it("updateReportImage returns 400 when ids are missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await updateReportImage(ctx);
    expect(res.status).toBe(400);
  });

  it("updateReportImage returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ imageUrl: "https://example.com/x.png" });
    (reportExportService.updateReportImageService as jest.Mock).mockResolvedValue({ error: "bad", status: 422 });
    const res = await updateReportImage(ctx);
    expect(res.status).toBe(422);
  });

  it("updateReportImage falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ imageUrl: "https://example.com/x.png" });
    (reportExportService.updateReportImageService as jest.Mock).mockResolvedValue({ error: "bad" });
    const res = await updateReportImage(ctx);
    expect(res.status).toBe(500);
  });

  it("updateReportDescription returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ description: "hello" });
    (reportExportService.updateReportDescriptionService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await updateReportDescription(ctx);
    expect(res.status).toBe(200);
  });

  it("updateReportDescription returns 400 when ids are missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await updateReportDescription(ctx);
    expect(res.status).toBe(400);
  });

  it("updateReportDescription returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ description: "hello" });
    (reportExportService.updateReportDescriptionService as jest.Mock).mockResolvedValue({ error: "conflict", status: 409 });
    const res = await updateReportDescription(ctx);
    expect(res.status).toBe(409);
  });

  it("updateReportDescription falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ description: "hello" });
    (reportExportService.updateReportDescriptionService as jest.Mock).mockResolvedValue({ error: "conflict" });
    const res = await updateReportDescription(ctx);
    expect(res.status).toBe(500);
  });

  it("updateReportDescription returns 400 if description is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({});
    const res = await updateReportDescription(ctx);
    expect(res.status).toBe(400);
  });

  it("exportFormF returns file response", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    (reportExportService.exportFormFService as jest.Mock).mockResolvedValue({ data: { html: "<h1>f</h1>" } });
    const res = await exportFormF(ctx);
    expect(res.status).toBe(200);
  });

  it("exportFormF returns 400 when caseId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await exportFormF(ctx);
    expect(res.status).toBe(400);
  });

  it("exportFormF returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    (reportExportService.exportFormFService as jest.Mock).mockResolvedValue({ error: "failed", status: 503 });
    const res = await exportFormF(ctx);
    expect(res.status).toBe(503);
  });

  it("exportFormF falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    (reportExportService.exportFormFService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await exportFormF(ctx);
    expect(res.status).toBe(500);
  });

  it("emailReport returns 400 if destination email missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({});
    const res = await emailReport(ctx);
    expect(res.status).toBe(400);
  });

  it("emailReport returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await emailReport(ctx);
    expect(res.status).toBe(400);
  });

  it("emailReport returns 500 when email service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ email: "to@example.com" });
    (reportExportService.emailReportService as jest.Mock).mockRejectedValue(new Error("smtp down"));
    const res = await emailReport(ctx);
    expect(res.status).toBe(500);
  });

  it("updateReportImage returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await updateReportImage(ctx);
    expect(res.status).toBe(400);
  });

  it("updateReportDescription returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await updateReportDescription(ctx);
    expect(res.status).toBe(400);
  });

  it("exportReportHtml returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    jest.spyOn(reportExportService, "exportReportHtmlService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await exportReportHtml(ctx);
    expect(res.status).toBe(500);
  });

  it("printPatientReport returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    jest.spyOn(reportExportService, "printPatientReportService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await printPatientReport(ctx);
    expect(res.status).toBe(500);
  });

  it("updateReportImage (export) returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ imageUrl: "https://example.com/x.png" });
    jest.spyOn(reportExportService, "updateReportImageService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await updateReportImage(ctx);
    expect(res.status).toBe(500);
  });

  it("updateReportDescription returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ description: "hello" });
    jest.spyOn(reportExportService, "updateReportDescriptionService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await updateReportDescription(ctx);
    expect(res.status).toBe(500);
  });

  it("exportFormF returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    jest.spyOn(reportExportService, "exportFormFService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await exportFormF(ctx);
    expect(res.status).toBe(500);
  });

  it("emailReport outer catch returns 500 when param throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation(() => { throw new Error("param crash"); });
    const res = await emailReport(ctx);
    expect(res.status).toBe(500);
  });

  it("exportReportHtml uses empty string when user email is null", async () => {
    const ctx = makeCtx() as any;
    ctx.get.mockReturnValue({ id: "user-1", email: null });
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportExportService.exportReportHtmlService as jest.Mock).mockResolvedValue({ data: { html: "<h1>x</h1>", filename: "x.html" } });
    const res = await exportReportHtml(ctx);
    expect(res.status).toBe(200);
  });

  it("exportReportMarkdown uses empty string when user email is null", async () => {
    const ctx = makeCtx() as any;
    ctx.get.mockReturnValue({ id: "user-1", email: null });
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportExportService.exportReportMarkdownService as jest.Mock).mockResolvedValue({ data: { md: "# x", filename: "x.md" } });
    const res = await exportReportMarkdown(ctx);
    expect(res.status).toBe(200);
  });

  it("exportReportMarkdown falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportExportService.exportReportMarkdownService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await exportReportMarkdown(ctx);
    expect(res.status).toBe(500);
  });

  it("emailReport falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ email: "to@example.com" });
    (reportExportService.emailReportService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await emailReport(ctx);
    expect(res.status).toBe(500);
  });

  it("exportFormF catch returns 500 for non-Error throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    jest.spyOn(reportExportService, "exportFormFService").mockImplementationOnce(() => { throw "raw string error"; });
    const res = await exportFormF(ctx);
    expect(res.status).toBe(500);
  });

  it("emailReport uses empty string when user email is null", async () => {
    const ctx = makeCtx() as any;
    ctx.get.mockReturnValue({ id: "user-1", email: null });
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    ctx.req.json.mockResolvedValue({ email: "to@example.com" });
    (reportExportService.emailReportService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await emailReport(ctx);
    expect(res.status).toBe(200);
  });

  it("printPatientReport uses empty string when user email is null", async () => {
    const ctx = makeCtx() as any;
    ctx.get.mockReturnValue({ id: "user-1", email: null });
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (reportExportService.printPatientReportService as jest.Mock).mockResolvedValue({ data: { html: "<h1>x</h1>" } });
    const res = await printPatientReport(ctx);
    expect(res.status).toBe(200);
  });

  describe("exportFormF debug logging coverage", () => {
    it("exportFormF skips debug in production environment", async () => {
      const ctx = makeCtx() as any;
      ctx.env = { ENVIRONMENT: "production" };
      ctx.req.param.mockReturnValue("case-1");
      (reportExportService.exportFormFService as jest.Mock).mockResolvedValue({ data: { html: "<h1>f</h1>" } });
      const res = await exportFormF(ctx);
      expect(res.status).toBe(200);
    });

    it("exportFormF skips debug when NODE_ENV is production", async () => {
      const originalNodeEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = "production";
      const ctx = makeCtx() as any;
      ctx.req.param.mockReturnValue("case-1");
      (reportExportService.exportFormFService as jest.Mock).mockResolvedValue({ data: { html: "<h1>f</h1>" } });
      const res = await exportFormF(ctx);
      expect(res.status).toBe(200);
      process.env.NODE_ENV = originalNodeEnv;
    });

    it("exportFormF skips debug when missing caseId in production", async () => {
      const ctx = makeCtx() as any;
      ctx.env = { ENVIRONMENT: "production" };
      ctx.req.param.mockReturnValue("");
      const res = await exportFormF(ctx);
      expect(res.status).toBe(400);
    });

    it("exportFormF skips debug when processing in production", async () => {
      const ctx = makeCtx() as any;
      ctx.env = { ENVIRONMENT: "production" };
      ctx.req.param.mockReturnValue("case-1");
      (reportExportService.exportFormFService as jest.Mock).mockResolvedValue({ data: { html: "<h1>f</h1>" } });
      const res = await exportFormF(ctx);
      expect(res.status).toBe(200);
    });
  });
});
