import { requestId, auditLog } from "../../middleware/audit";
import * as Sentry from "@sentry/cloudflare";

jest.mock("@sentry/cloudflare", () => ({
    setTag: jest.fn(),
}));

describe("Audit Middleware", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe("requestId", () => {
        it("uses X-Request-ID header if it is perfectly present", async () => {
            const mockContext = {
                req: { header: jest.fn().mockReturnValue("existing-id-1234") },
                header: jest.fn()
            } as any;
            const next = jest.fn();

            await requestId(mockContext, next);

            expect(mockContext.req.header).toHaveBeenCalledWith("X-Request-ID");
            expect(Sentry.setTag).toHaveBeenCalledWith("request_id", "existing-id-1234");
            expect(mockContext.header).toHaveBeenCalledWith("X-Request-ID", "existing-id-1234");
            expect(next).toHaveBeenCalled();
        });

        it("generates a new UUID when X-Request-ID header is explicitly absent", async () => {
            const mockContext = {
                req: { header: jest.fn().mockReturnValue(undefined) },
                header: jest.fn()
            } as any;
            const next = jest.fn();

            // Intercept internal crypto context bindings
            (global as any).crypto = { randomUUID: () => "generated-uuid-5678" };

            await requestId(mockContext, next);

            expect(Sentry.setTag).toHaveBeenCalledWith("request_id", "generated-uuid-5678");
            expect(mockContext.header).toHaveBeenCalledWith("X-Request-ID", "generated-uuid-5678");
        });
    });

    describe("auditLog", () => {
        let consoleLogSpy: jest.SpyInstance;

        beforeEach(() => {
            consoleLogSpy = jest.spyOn(console, "log").mockImplementation(() => {});
        });

        afterEach(() => {
            consoleLogSpy.mockRestore();
        });

        it("logs standard audit JSON successfully after next() with full context (no user)", async () => {
            const mockContext = {
                req: { 
                    method: "POST", 
                    path: "/api/test",
                    header: jest.fn((key) => {
                        if (key === "CF-Connecting-IP") return "1.2.3.4";
                        if (key === "CF-IPCountry") return "US";
                        return undefined;
                    })
                },
                res: { 
                    headers: new Headers({ "X-Request-ID": "test-req-id" }), 
                    status: 201 
                },
                get: jest.fn().mockReturnValue(undefined) // Simulate No User Context Config
            } as any;
            const next = jest.fn().mockResolvedValue(undefined);

            await auditLog(mockContext, next);

            expect(next).toHaveBeenCalled();
            expect(consoleLogSpy).toHaveBeenCalledTimes(1);

            const loggedOutput = JSON.parse(consoleLogSpy.mock.calls[0][0]);
            expect(loggedOutput.type).toBe("AUDIT");
            expect(loggedOutput.method).toBe("POST");
            expect(loggedOutput.path).toBe("/api/test");
            expect(loggedOutput.status).toBe(201);
            expect(loggedOutput.requestId).toBe("test-req-id");
            expect(loggedOutput.userId).toBeNull();
            expect(loggedOutput.ip).toBe("1.2.3.4");
            expect(loggedOutput.country).toBe("US");
        });

        it("logs userId and falls back to X-Forwarded-For when CF header absent", async () => {
            const mockContext = {
                req: { 
                    method: "GET", 
                    path: "/api/protected",
                    header: jest.fn((key) => {
                        if (key === "X-Forwarded-For") return "5.6.7.8";
                        return undefined; // CF-Connecting-IP is missing, CF-IPCountry is missing
                    })
                },
                res: { 
                    headers: new Headers(), // missing X-Request-ID tracking causes fallback to 'unknown'
                    status: 200 
                },
                get: jest.fn().mockReturnValue({ id: "user-456" }) // Simulate Existing Profile Data
            } as any;
            const next = jest.fn().mockResolvedValue(undefined);

            await auditLog(mockContext, next);

            const loggedOutput = JSON.parse(consoleLogSpy.mock.calls[0][0]);
            expect(loggedOutput.requestId).toBe("unknown");
            expect(loggedOutput.userId).toBe("user-456");
            expect(loggedOutput.ip).toBe("5.6.7.8");
            expect(loggedOutput.country).toBeNull();
        });

        it("logs null IP securely when both CF-Connecting-IP and X-Forwarded-For are explicitly absent", async () => {
            const mockContext = {
                req: { 
                    method: "PUT", 
                    path: "/api/check",
                    header: jest.fn(() => undefined)
                },
                res: { 
                    headers: new Headers(), 
                    status: 404 
                },
                get: jest.fn().mockReturnValue(undefined)
            } as any;
            const next = jest.fn().mockResolvedValue(undefined);

            await auditLog(mockContext, next);

            const loggedOutput = JSON.parse(consoleLogSpy.mock.calls[0][0]);
            expect(loggedOutput.ip).toBeNull();
        });
    });
});
