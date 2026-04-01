import {
	getCollectionInformation,
	exportCollectionPDF,
	exportCollectionExcel,
	exportCollectionMarkdown,
	exportModifiedCollection,
} from "../../controllers/collectionController";
import * as collectionService from "../../services/collectionService";

jest.mock("../../db", () => ({
	getSupabaseAdmin: jest.fn(() => ({})),
}));

jest.mock("../../services/collectionService", () => ({
	getCollectionInformationService: jest.fn(),
	exportCollectionPDFService: jest.fn(),
	exportCollectionExcelService: jest.fn(),
	exportCollectionMarkdownService: jest.fn(),
	exportModifiedCollectionService: jest.fn(),
}));

const makeCtx = () => ({
	env: {},
	req: {
		query: jest.fn().mockReturnValue({}),
		json: jest.fn().mockResolvedValue({}),
	},
	get: jest.fn().mockReturnValue({ id: "user-1" }),
	json: jest.fn().mockImplementation((data, status) => ({ data, status })),
});

describe("collectionController endpoints", () => {
	beforeEach(() => jest.clearAllMocks());

	it("getCollectionInformation returns 200", async () => {
		const ctx = makeCtx() as any;
		(collectionService.getCollectionInformationService as jest.Mock).mockResolvedValue({ data: {} });
		const res = await getCollectionInformation(ctx);
		expect(res.status).toBe(200);
	});

	it("getCollectionInformation returns 400 for invalid date range", async () => {
		const ctx = makeCtx() as any;
		ctx.req.query.mockReturnValue({ startDate: "bad", endDate: "also-bad" });
		const res = await getCollectionInformation(ctx);
		expect(res.status).toBe(400);
	});

	it("getCollectionInformation falls back to 500 when service status is missing", async () => {
		const ctx = makeCtx() as any;
		(collectionService.getCollectionInformationService as jest.Mock).mockResolvedValue({ error: "failed" });
		const res = await getCollectionInformation(ctx);
		expect(res.status).toBe(500);
	});

	it("getCollectionInformation returns 500 when query parsing throws", async () => {
		const ctx = makeCtx() as any;
		ctx.req.query.mockImplementation(() => {
			throw new Error("boom");
		});
		const res = await getCollectionInformation(ctx);
		expect(res.status).toBe(500);
	});

	it("exportCollectionPDF returns file response", async () => {
		const ctx = makeCtx() as any;
		(collectionService.exportCollectionPDFService as jest.Mock).mockResolvedValue({
			data: { content: "<html></html>", contentType: "text/html", filename: "a.html" },
		});
		const res = await exportCollectionPDF(ctx);
		expect(res.status).toBe(200);
	});

	it("exportCollectionPDF returns service error status", async () => {
		const ctx = makeCtx() as any;
		(collectionService.exportCollectionPDFService as jest.Mock).mockResolvedValue({ error: "failed", status: 502 });
		const res = await exportCollectionPDF(ctx);
		expect(res.status).toBe(502);
	});

	it("exportCollectionPDF falls back to 500 when service status is missing", async () => {
		const ctx = makeCtx() as any;
		(collectionService.exportCollectionPDFService as jest.Mock).mockResolvedValue({ error: "failed" });
		const res = await exportCollectionPDF(ctx);
		expect(res.status).toBe(500);
	});

	it("exportCollectionPDF returns 500 when service throws", async () => {
		const ctx = makeCtx() as any;
		(collectionService.exportCollectionPDFService as jest.Mock).mockRejectedValue(new Error("boom"));
		const res = await exportCollectionPDF(ctx);
		expect(res.status).toBe(500);
	});

	it("exportCollectionExcel returns file response", async () => {
		const ctx = makeCtx() as any;
		(collectionService.exportCollectionExcelService as jest.Mock).mockResolvedValue({
			data: { content: "x", contentType: "application/x", filename: "a.xlsx" },
		});
		const res = await exportCollectionExcel(ctx);
		expect(res.status).toBe(200);
	});

	it("exportCollectionExcel falls back to 500 when service status is missing", async () => {
		const ctx = makeCtx() as any;
		(collectionService.exportCollectionExcelService as jest.Mock).mockResolvedValue({ error: "failed" });
		const res = await exportCollectionExcel(ctx);
		expect(res.status).toBe(500);
	});

	it("exportCollectionMarkdown returns file response", async () => {
		const ctx = makeCtx() as any;
		(collectionService.exportCollectionMarkdownService as jest.Mock).mockResolvedValue({
			data: { content: "# x", contentType: "text/markdown", filename: "a.md" },
		});
		const res = await exportCollectionMarkdown(ctx);
		expect(res.status).toBe(200);
	});

	it("exportCollectionMarkdown falls back to 500 when service status is missing", async () => {
		const ctx = makeCtx() as any;
		(collectionService.exportCollectionMarkdownService as jest.Mock).mockResolvedValue({ error: "failed" });
		const res = await exportCollectionMarkdown(ctx);
		expect(res.status).toBe(500);
	});

	it("exportModifiedCollection returns file response", async () => {
		const ctx = makeCtx() as any;
		ctx.req.json.mockResolvedValue({ percentage: 10, format: "pdf" });
		(collectionService.exportModifiedCollectionService as jest.Mock).mockResolvedValue({
			data: { content: "x", contentType: "text/html", filename: "m.html" },
		});
		const res = await exportModifiedCollection(ctx);
		expect(res.status).toBe(200);
	});

	it("exportModifiedCollection returns 400 for invalid payload", async () => {
		const ctx = makeCtx() as any;
		ctx.req.json.mockResolvedValue({ percentage: -5, format: "pdf" });
		const res = await exportModifiedCollection(ctx);
		expect(res.status).toBe(400);
	});

	it("exportModifiedCollection returns 400 when json parsing fails", async () => {
		const ctx = makeCtx() as any;
		ctx.req.json.mockRejectedValue(new Error("bad json"));
		const res = await exportModifiedCollection(ctx);
		expect(res.status).toBe(400);
	});

	it("exportModifiedCollection returns service error status", async () => {
		const ctx = makeCtx() as any;
		ctx.req.json.mockResolvedValue({ percentage: 10, format: "pdf" });
		(collectionService.exportModifiedCollectionService as jest.Mock).mockResolvedValue({ error: "failed", status: 500 });
		const res = await exportModifiedCollection(ctx);
		expect(res.status).toBe(500);
	});

	it("exportModifiedCollection falls back to 500 when service status is missing", async () => {
		const ctx = makeCtx() as any;
		ctx.req.json.mockResolvedValue({ percentage: 10, format: "pdf" });
		(collectionService.exportModifiedCollectionService as jest.Mock).mockResolvedValue({ error: "failed" });
		const res = await exportModifiedCollection(ctx);
		expect(res.status).toBe(500);
	});

	it("exportCollectionExcel returns 500 when service throws", async () => {
		const ctx = makeCtx() as any;
		jest.spyOn(collectionService, "exportCollectionExcelService").mockRejectedValueOnce(new Error("unexpected crash"));
		const res = await exportCollectionExcel(ctx);
		expect(res.status).toBe(500);
	});

	it("exportCollectionMarkdown returns 500 when service throws", async () => {
		const ctx = makeCtx() as any;
		jest.spyOn(collectionService, "exportCollectionMarkdownService").mockRejectedValueOnce(new Error("unexpected crash"));
		const res = await exportCollectionMarkdown(ctx);
		expect(res.status).toBe(500);
	});

	it("exportModifiedCollection returns 500 when service throws", async () => {
		const ctx = makeCtx() as any;
		ctx.req.json.mockResolvedValue({ percentage: 10, format: "pdf" });
		jest.spyOn(collectionService, "exportModifiedCollectionService").mockRejectedValueOnce(new Error("unexpected crash"));
		const res = await exportModifiedCollection(ctx);
		expect(res.status).toBe(500);
	});
});
