import {
  uploadReportFile,
  getSignedUrl,
  deleteReportFile,
  listFiles,
  getSignedUrlFromUrl,
} from "../../controllers/uploadController";
import * as uploadService from "../../services/uploadService";

jest.mock("../../db", () => ({
  getSupabase: jest.fn(() => ({})),
  getSupabaseAdmin: jest.fn(() => ({})),
}));

jest.mock("../../services/uploadService", () => ({
  uploadReportFileService: jest.fn(),
  getSignedUrlService: jest.fn(),
  deleteReportFileService: jest.fn(),
  listFilesService: jest.fn(),
  getSignedUrlHandlerService: jest.fn(),
}));

const makeCtx = () => ({
  env: {},
  req: {
    formData: jest.fn(),
    param: jest.fn(),
    query: jest.fn(),
  },
  get: jest.fn().mockReturnValue({ id: "user-1" }),
  json: jest.fn().mockImplementation((data, status) => ({ data, status })),
});

describe("uploadController", () => {
  beforeEach(() => jest.clearAllMocks());

  it("uploadReportFile returns 200", async () => {
    const ctx = makeCtx() as any;
    const fakeFile = { name: "a.pdf", size: 1, type: "application/pdf" } as unknown as File;
    ctx.req.formData.mockResolvedValue({
      get: jest.fn((k: string) => (k === "file" ? fakeFile : null)),
    });
    (uploadService.uploadReportFileService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await uploadReportFile(ctx);
    expect(res.status).toBe(200);
  });

  it("uploadReportFile returns 400 when file is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.formData.mockResolvedValue({
      get: jest.fn().mockReturnValue(null),
    });

    const res = await uploadReportFile(ctx);
    expect(res.status).toBe(400);
  });

  it("uploadReportFile returns 400 when file entry is string", async () => {
    const ctx = makeCtx() as any;
    ctx.req.formData.mockResolvedValue({
      get: jest.fn((k: string) => (k === "file" ? "not-a-file" : null)),
    });

    const res = await uploadReportFile(ctx);
    expect(res.status).toBe(400);
  });

  it("uploadReportFile returns service error status", async () => {
    const ctx = makeCtx() as any;
    const fakeFile = { name: "a.pdf", size: 1, type: "application/pdf" } as unknown as File;
    ctx.req.formData.mockResolvedValue({
      get: jest.fn((k: string) => (k === "file" ? fakeFile : null)),
    });
    (uploadService.uploadReportFileService as jest.Mock).mockResolvedValue({ error: "failed", status: 422 });

    const res = await uploadReportFile(ctx);
    expect(res.status).toBe(422);
  });

  it("uploadReportFile falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    const fakeFile = { name: "a.pdf", size: 1, type: "application/pdf" } as unknown as File;
    ctx.req.formData.mockResolvedValue({
      get: jest.fn((k: string) => (k === "file" ? fakeFile : null)),
    });
    (uploadService.uploadReportFileService as jest.Mock).mockResolvedValue({ error: "failed" });

    const res = await uploadReportFile(ctx);
    expect(res.status).toBe(500);
  });

  it("uploadReportFile returns 500 when formData throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.formData.mockRejectedValue(new Error("boom"));

    const res = await uploadReportFile(ctx);
    expect(res.status).toBe(500);
  });

  it("getSignedUrl returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("file.pdf");
    (uploadService.getSignedUrlService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await getSignedUrl(ctx);
    expect(res.status).toBe(200);
  });

  it("getSignedUrl returns 400 when filename is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue(undefined);
    const res = await getSignedUrl(ctx);
    expect(res.status).toBe(400);
  });

  it("getSignedUrl returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("file.pdf");
    (uploadService.getSignedUrlService as jest.Mock).mockResolvedValue({ error: "nope", status: 404 });
    const res = await getSignedUrl(ctx);
    expect(res.status).toBe(404);
  });

  it("getSignedUrl falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("file.pdf");
    (uploadService.getSignedUrlService as jest.Mock).mockResolvedValue({ error: "nope" });
    const res = await getSignedUrl(ctx);
    expect(res.status).toBe(500);
  });

  it("getSignedUrl returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("file.pdf");
    (uploadService.getSignedUrlService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await getSignedUrl(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteReportFile returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("file.pdf");
    (uploadService.deleteReportFileService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await deleteReportFile(ctx);
    expect(res.status).toBe(200);
  });

  it("deleteReportFile returns 400 when filename is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue(undefined);
    const res = await deleteReportFile(ctx);
    expect(res.status).toBe(400);
  });

  it("deleteReportFile returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("file.pdf");
    (uploadService.deleteReportFileService as jest.Mock).mockResolvedValue({ error: "nope", status: 409 });
    const res = await deleteReportFile(ctx);
    expect(res.status).toBe(409);
  });

  it("deleteReportFile falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("file.pdf");
    (uploadService.deleteReportFileService as jest.Mock).mockResolvedValue({ error: "nope" });
    const res = await deleteReportFile(ctx);
    expect(res.status).toBe(500);
  });

  it("deleteReportFile returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.param.mockReturnValue("file.pdf");
    (uploadService.deleteReportFileService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await deleteReportFile(ctx);
    expect(res.status).toBe(500);
  });

  it("listFiles returns 200", async () => {
    const ctx = makeCtx() as any;
    (uploadService.listFilesService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await listFiles(ctx);
    expect(res.status).toBe(200);
  });

  it("listFiles returns service error status", async () => {
    const ctx = makeCtx() as any;
    (uploadService.listFilesService as jest.Mock).mockResolvedValue({ error: "nope", status: 500 });
    const res = await listFiles(ctx);
    expect(res.status).toBe(500);
  });

  it("listFiles falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    (uploadService.listFilesService as jest.Mock).mockResolvedValue({ error: "nope" });
    const res = await listFiles(ctx);
    expect(res.status).toBe(500);
  });

  it("listFiles returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    (uploadService.listFilesService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await listFiles(ctx);
    expect(res.status).toBe(500);
  });

  it("getSignedUrlFromUrl returns 200", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue("https://example.com/x");
    (uploadService.getSignedUrlHandlerService as jest.Mock).mockResolvedValue({ data: {} });
    const res = await getSignedUrlFromUrl(ctx);
    expect(res.status).toBe(200);
  });

  it("getSignedUrlFromUrl returns service error status", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue("https://example.com/x");
    (uploadService.getSignedUrlHandlerService as jest.Mock).mockResolvedValue({ error: "bad", status: 401 });
    const res = await getSignedUrlFromUrl(ctx);
    expect(res.status).toBe(401);
  });

  it("getSignedUrlFromUrl falls back to 500 when service status is missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue("https://example.com/x");
    (uploadService.getSignedUrlHandlerService as jest.Mock).mockResolvedValue({ error: "bad" });
    const res = await getSignedUrlFromUrl(ctx);
    expect(res.status).toBe(500);
  });

  it("getSignedUrlFromUrl returns 500 when service throws", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue("https://example.com/x");
    (uploadService.getSignedUrlHandlerService as jest.Mock).mockRejectedValue(new Error("boom"));
    const res = await getSignedUrlFromUrl(ctx);
    expect(res.status).toBe(500);
  });

  it("getSignedUrlFromUrl uses fallback error message when thrown error has no message", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue("https://example.com/x");
    (uploadService.getSignedUrlHandlerService as jest.Mock).mockRejectedValue({});
    const res = await getSignedUrlFromUrl(ctx);
    expect(res.status).toBe(500);
  });

  it("getSignedUrlFromUrl returns 400 when url missing", async () => {
    const ctx = makeCtx() as any;
    ctx.req.query.mockReturnValue("");
    const res = await getSignedUrlFromUrl(ctx);
    expect(res.status).toBe(400);
  });
});
