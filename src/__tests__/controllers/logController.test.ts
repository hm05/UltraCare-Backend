import { getOrganizationLogs } from "../../controllers/logController";
import * as logService from "../../services/logService";

jest.mock("../../db", () => ({
	getSupabaseAdmin: jest.fn(() => ({})),
}));

jest.mock("../../services/logService", () => ({
	getOrganizationLogsService: jest.fn(),
}));

describe("logController", () => {
	beforeEach(() => jest.clearAllMocks());

	it("getOrganizationLogs returns 200", async () => {
		const ctx: any = {
			env: {},
			get: jest.fn().mockReturnValue({ id: "user-1" }),
			json: jest.fn().mockImplementation((data, status) => ({ data, status })),
		};

		(logService.getOrganizationLogsService as jest.Mock).mockResolvedValue({ data: { logs: [] } });

		const res = await getOrganizationLogs(ctx);
		expect(res.status).toBe(200);
	});

	it("getOrganizationLogs returns service error status", async () => {
		const ctx: any = {
			env: {},
			get: jest.fn().mockReturnValue({ id: "user-1" }),
			json: jest.fn().mockImplementation((data, status) => ({ data, status })),
		};

		(logService.getOrganizationLogsService as jest.Mock).mockResolvedValue({ error: "denied", status: 403 });

		const res = await getOrganizationLogs(ctx);
		expect(res.status).toBe(403);
	});

	it("getOrganizationLogs falls back to 500 when service status is missing", async () => {
		const ctx: any = {
			env: {},
			get: jest.fn().mockReturnValue({ id: "user-1" }),
			json: jest.fn().mockImplementation((data, status) => ({ data, status })),
		};

		(logService.getOrganizationLogsService as jest.Mock).mockResolvedValue({ error: "denied" });

		const res = await getOrganizationLogs(ctx);
		expect(res.status).toBe(500);
	});

	it("getOrganizationLogs returns 500 on thrown error", async () => {
		const ctx: any = {
			env: {},
			get: jest.fn().mockReturnValue({ id: "user-1" }),
			json: jest.fn().mockImplementation((data, status) => ({ data, status })),
		};

		(logService.getOrganizationLogsService as jest.Mock).mockRejectedValue(new Error("boom"));

		const res = await getOrganizationLogs(ctx);
		expect(res.status).toBe(500);
	});
});
