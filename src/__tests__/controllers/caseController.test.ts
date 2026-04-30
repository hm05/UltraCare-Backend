import {
  createCase,
  editCase,
  deleteCase,
  logVisit,
  createReport,
  getDailyCases,
  getCaseDetail,
  listAllCases,
  deleteReport,
  createDocument,
  deleteDocument,
} from "../../controllers/caseController";
import * as caseService from "../../services/caseService";


jest.mock("../../services/caseService", () => ({
  createCaseService: jest.fn(),
  editCaseService: jest.fn(),
  deleteCaseService: jest.fn(),
  logVisitService: jest.fn(),
  createReportService: jest.fn(),
  getDailyCasesService: jest.fn(),
  getCaseDetailService: jest.fn(),
  listAllCasesService: jest.fn(),
  deleteReportService: jest.fn(),
  createDocumentService: jest.fn(),
  deleteDocumentService: jest.fn(),
}));

const makeCtx = () => ({
  env: {},
  req: {
    json: jest.fn().mockResolvedValue({}),
    param: jest.fn(),
    query: jest.fn(),
  },
  get: jest.fn().mockReturnValue({ id: "user-1" }),
  json: jest.fn().mockImplementation((data, status) => ({ data, status })),
});

describe("caseController endpoints", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("createCase returns 201 on success", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      patientId: "123e4567-e89b-12d3-a456-426614174000",
      serviceType: "Sonography",
      paymentMode: "Cash",
    });
    (caseService.createCaseService as jest.Mock).mockResolvedValue({ data: { id: "c1" } });

    const res = await createCase(ctx);
    expect(res.status).toBe(201);
  });

  it("createCase returns 400 for invalid payload", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({});
    const res = await createCase(ctx);
    expect(res.status).toBe(400);
  });

  it("createCase returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await createCase(ctx);
    expect(res.status).toBe(400);
  });

  it("createCase returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({
      patientId: "123e4567-e89b-12d3-a456-426614174000",
      serviceType: "Sonography",
      paymentMode: "Cash",
    });
    (caseService.createCaseService as jest.Mock).mockResolvedValue({ error: "failed", status: 409 });
    const res = await createCase(ctx);
    expect(res.status).toBe(409);
  });

  it("editCase returns 200 on success", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ serviceType: "X-Ray" });
    (caseService.editCaseService as jest.Mock).mockResolvedValue({ data: { id: "case-1" } });

    const res = await editCase(ctx);
    expect(res.status).toBe(200);
  });

  it("editCase returns 400 when caseId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await editCase(ctx);
    expect(res.status).toBe(400);
  });

  it("editCase still succeeds when json parsing fails and payload falls back", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    (caseService.editCaseService as jest.Mock).mockResolvedValue({ data: { id: "case-1" } });
    const res = await editCase(ctx);
    expect(res.status).toBe(200);
  });

  it("editCase returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ serviceType: "X-Ray" });
    (caseService.editCaseService as jest.Mock).mockResolvedValue({ error: "denied", status: 403 });
    const res = await editCase(ctx);
    expect(res.status).toBe(403);
  });

  it("deleteCase returns 200 on success", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    (caseService.deleteCaseService as jest.Mock).mockResolvedValue({ data: { id: "case-1" } });

    const res = await deleteCase(ctx);
    expect(res.status).toBe(200);
  });

  it("deleteCase returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    (caseService.deleteCaseService as jest.Mock).mockResolvedValue({ error: "nope", status: 409 });
    const res = await deleteCase(ctx);
    expect(res.status).toBe(409);
  });

  it("deleteCase returns 400 when caseId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await deleteCase(ctx);
    expect(res.status).toBe(400);
  });

  it("logVisit returns 201 on success", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ notes: "visit" });
    (caseService.logVisitService as jest.Mock).mockResolvedValue({ data: { id: "v1" } });

    const res = await logVisit(ctx);
    expect(res.status).toBe(201);
  });

  it("logVisit returns 400 when caseId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await logVisit(ctx);
    expect(res.status).toBe(400);
  });

  it("logVisit still succeeds when json parsing fails and payload falls back", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    (caseService.logVisitService as jest.Mock).mockResolvedValue({ data: { id: "v1" } });
    const res = await logVisit(ctx);
    expect(res.status).toBe(201);
  });

  it("logVisit returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ notes: "visit" });
    (caseService.logVisitService as jest.Mock).mockResolvedValue({ error: "failed", status: 422 });
    const res = await logVisit(ctx);
    expect(res.status).toBe(422);
  });

  it("createReport returns 201 on success", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ content: "ok" });
    (caseService.createReportService as jest.Mock).mockResolvedValue({ data: { id: "r1" } });

    const res = await createReport(ctx);
    expect(res.status).toBe(201);
  });

  it("createReport returns 400 when caseId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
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
    ctx.req.json.mockResolvedValue({ content: "ok" });
    (caseService.createReportService as jest.Mock).mockResolvedValue({ error: "failed", status: 409 });
    const res = await createReport(ctx);
    expect(res.status).toBe(409);
  });

  it("getDailyCases returns 200 on success", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockImplementation((k: string) => k === "date" ? "2024-03-15" : undefined);
    (caseService.getDailyCasesService as jest.Mock).mockResolvedValue({ data: [] });

    const res = await getDailyCases(ctx);
    expect(res.status).toBe(200);
  });

  it("getDailyCases returns 400 for invalid date", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockImplementation((k: string) => k === "date" ? "not-a-date" : undefined);
    const res = await getDailyCases(ctx);
    expect(res.status).toBe(400);
  });

  it("getDailyCases returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockImplementation((k: string) => k === "date" ? "2024-03-15" : undefined);
    (caseService.getDailyCasesService as jest.Mock).mockResolvedValue({ error: "failed", status: 500 });
    const res = await getDailyCases(ctx);
    expect(res.status).toBe(500);
  });

  it("getDailyCases uses fallback date when query date missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockImplementation(() => undefined);
    (caseService.getDailyCasesService as jest.Mock).mockResolvedValue({ data: [] });
    const res = await getDailyCases(ctx);
    expect(res.status).toBe(200);
  });

  it("getCaseDetail returns 200 on success", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    (caseService.getCaseDetailService as jest.Mock).mockResolvedValue({ data: { id: "case-1" } });

    const res = await getCaseDetail(ctx);
    expect(res.status).toBe(200);
  });

  it("getCaseDetail returns 400 when caseId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await getCaseDetail(ctx);
    expect(res.status).toBe(400);
  });

  it("getCaseDetail returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    (caseService.getCaseDetailService as jest.Mock).mockResolvedValue({ error: "failed", status: 404 });
    const res = await getCaseDetail(ctx);
    expect(res.status).toBe(404);
  });

  it("listAllCases returns 200 on success", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockImplementation((k?: string) => {
      if (k === "q") return "john";
      if (k === "page") return "1";
      if (k === "limit") return "10";
      return { q: "john", page: "1", limit: "10" };
    });
    (caseService.listAllCasesService as jest.Mock).mockResolvedValue({ data: { cases: [] } });

    const res = await listAllCases(ctx);
    expect(res.status).toBe(200);
  });

  it("listAllCases returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockImplementation((k?: string) => {
      if (k === "q") return "";
      if (k === "page") return "1";
      if (k === "limit") return "10";
      return {};
    });
    (caseService.listAllCasesService as jest.Mock).mockResolvedValue({ error: "failed", status: 503 });
    const res = await listAllCases(ctx);
    expect(res.status).toBe(503);
  });

  it("listAllCases passes raw page and limit (no clamping)", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockImplementation((k?: string) => {
      if (k === "q") return "  john  ";
      if (k === "page") return "0";
      if (k === "limit") return "1000";
      return {};
    });
    (caseService.listAllCasesService as jest.Mock).mockResolvedValue({ data: { cases: [] } });
    const res = await listAllCases(ctx);
    expect(res.status).toBe(200);
    expect(caseService.listAllCasesService).toHaveBeenCalledWith(expect.anything(), "user-1", "  john  ", 0, 1000);
  });

  it("deleteReport returns 200 on success", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (caseService.deleteReportService as jest.Mock).mockResolvedValue({ data: null });

    const res = await deleteReport(ctx);
    expect(res.status).toBe(200);
  });

  it("deleteReport returns 400 when reportId missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : ""));
    const res = await deleteReport(ctx);
    expect(res.status).toBe(400);
  });

  it("deleteReport returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (caseService.deleteReportService as jest.Mock).mockResolvedValue({ error: "failed", status: 404 });
    const res = await deleteReport(ctx);
    expect(res.status).toBe(404);
  });

  it("createDocument returns 201 on success", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({
      fileUrl: "https://example.com/a.pdf",
      fileName: "a.pdf",
    });
    (caseService.createDocumentService as jest.Mock).mockResolvedValue({ data: { id: "d1" } });

    const res = await createDocument(ctx);
    expect(res.status).toBe(201);
  });

  it("createDocument returns 400 when caseId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("");
    const res = await createDocument(ctx);
    expect(res.status).toBe(400);
  });

  it("createDocument returns 400 for invalid payload", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ fileUrl: "bad-url" });
    const res = await createDocument(ctx);
    expect(res.status).toBe(400);
  });

  it("createDocument returns 400 when json parsing fails", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockRejectedValue(new Error("bad json"));
    const res = await createDocument(ctx);
    expect(res.status).toBe(400);
  });

  it("createDocument returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({
      fileUrl: "https://example.com/a.pdf",
      fileName: "a.pdf",
    });
    (caseService.createDocumentService as jest.Mock).mockResolvedValue({ error: "failed", status: 403 });
    const res = await createDocument(ctx);
    expect(res.status).toBe(403);
  });

  it("deleteDocument returns 200 on success", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "doc-1"));
    (caseService.deleteDocumentService as jest.Mock).mockResolvedValue({ data: null });

    const res = await deleteDocument(ctx);
    expect(res.status).toBe(200);
  });

  it("deleteDocument returns 400 when documentId is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : ""));
    const res = await deleteDocument(ctx);
    expect(res.status).toBe(400);
  });

  it("deleteDocument returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "doc-1"));
    (caseService.deleteDocumentService as jest.Mock).mockResolvedValue({ error: "failed", status: 409 });
    const res = await deleteDocument(ctx);
    expect(res.status).toBe(409);
  });

  it("createCase returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ patientId: "123e4567-e89b-12d3-a456-426614174000", serviceType: "Sonography", paymentMode: "Cash" });
    jest.spyOn(caseService, "createCaseService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await createCase(ctx);
    expect(res.status).toBe(500);
  });

  it("editCase returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ serviceType: "X-Ray" });
    jest.spyOn(caseService, "editCaseService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await editCase(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteCase returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    jest.spyOn(caseService, "deleteCaseService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await deleteCase(ctx);
    expect(res.status).toBe(500);
  });

  it("logVisit returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ notes: "visit" });
    jest.spyOn(caseService, "logVisitService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await logVisit(ctx);
    expect(res.status).toBe(500);
  });

  it("createReport (case) returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ content: "ok" });
    jest.spyOn(caseService, "createReportService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await createReport(ctx);
    expect(res.status).toBe(500);
  });

  it("getDailyCases returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockImplementation((k: string) => k === "date" ? "2024-03-15" : undefined);
    jest.spyOn(caseService, "getDailyCasesService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await getDailyCases(ctx);
    expect(res.status).toBe(500);
  });

  it("getCaseDetail returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    jest.spyOn(caseService, "getCaseDetailService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await getCaseDetail(ctx);
    expect(res.status).toBe(500);
  });

  it("listAllCases returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockImplementation((k?: string) => {
      if (k === "q") return "john";
      if (k === "page") return "1";
      if (k === "limit") return "10";
      return {};
    });
    jest.spyOn(caseService, "listAllCasesService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await listAllCases(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteReport returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    jest.spyOn(caseService, "deleteReportService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await deleteReport(ctx);
    expect(res.status).toBe(500);
  });

  it("createDocument returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ fileUrl: "https://example.com/a.pdf", fileName: "a.pdf" });
    jest.spyOn(caseService, "createDocumentService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await createDocument(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteDocument returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "doc-1"));
    jest.spyOn(caseService, "deleteDocumentService").mockRejectedValueOnce(new Error("unexpected crash"));
    const res = await deleteDocument(ctx);
    expect(res.status).toBe(500);
  });

  it("createCase falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.json.mockResolvedValue({ patientId: "123e4567-e89b-12d3-a456-426614174000", serviceType: "Sonography", paymentMode: "Cash" });
    (caseService.createCaseService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await createCase(ctx);
    expect(res.status).toBe(500);
  });

  it("editCase falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ serviceType: "X-Ray" });
    (caseService.editCaseService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await editCase(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteCase falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    (caseService.deleteCaseService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await deleteCase(ctx);
    expect(res.status).toBe(500);
  });

  it("logVisit falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ notes: "visit" });
    (caseService.logVisitService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await logVisit(ctx);
    expect(res.status).toBe(500);
  });

  it("createReport (case) falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ content: "ok" });
    (caseService.createReportService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await createReport(ctx);
    expect(res.status).toBe(500);
  });

  it("getDailyCases falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockImplementation((k: string) => k === "date" ? "2024-03-15" : undefined);
    (caseService.getDailyCasesService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await getDailyCases(ctx);
    expect(res.status).toBe(500);
  });

  it("getCaseDetail falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    (caseService.getCaseDetailService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await getCaseDetail(ctx);
    expect(res.status).toBe(500);
  });

  it("listAllCases falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockImplementation((k?: string) => {
      if (k === "q") return "john";
      if (k === "page") return "1";
      if (k === "limit") return "10";
      return {};
    });
    (caseService.listAllCasesService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await listAllCases(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteReport falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "rep-1"));
    (caseService.deleteReportService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await deleteReport(ctx);
    expect(res.status).toBe(500);
  });

  it("createDocument falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ fileUrl: "https://example.com/a.pdf", fileName: "a.pdf" });
    (caseService.createDocumentService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await createDocument(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteDocument falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockImplementation((k: string) => (k === "caseId" ? "case-1" : "doc-1"));
    (caseService.deleteDocumentService as jest.Mock).mockResolvedValue({ error: "failed" });
    const res = await deleteDocument(ctx);
    expect(res.status).toBe(500);
  });

  it("editCase returns 400 for invalid payload", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ serviceType: 12345 });
    const res = await editCase(ctx);
    expect(res.status).toBe(400);
  });

  it("logVisit returns 400 for invalid payload", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("case-1");
    ctx.req.json.mockResolvedValue({ notes: 99999 });
    const res = await logVisit(ctx);
    expect(res.status).toBe(400);
  });

  it("listAllCases uses default page and limit when query params are absent", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockImplementation((k?: string) => {
      if (k === "q") return "";
      if (k === "page") return undefined;
      if (k === "limit") return undefined;
      return {};
    });
    (caseService.listAllCasesService as jest.Mock).mockResolvedValue({ data: { cases: [] } });
    const res = await listAllCases(ctx);
    expect(res.status).toBe(200);
    expect(caseService.listAllCasesService).toHaveBeenCalledWith(expect.anything(), "user-1", "", 1, 10);
  });
});
