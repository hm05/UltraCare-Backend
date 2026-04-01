import * as Sentry from "@sentry/cloudflare";
import { captureServiceError } from "../../utils/sentry";

jest.mock("@sentry/cloudflare", () => ({
    captureException: jest.fn(),
}));

describe("captureServiceError", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("calls Sentry.captureException with error type and service tag", () => {
        const error = new Error("Test basic failure");
        captureServiceError(error, "myService");
        expect(Sentry.captureException).toHaveBeenCalledWith(error, {
            tags: { service: "myService" }
        });
    });

    it("includes extra tags alongside service tag when provided", () => {
        const error = new Error("Test complex failure");
        captureServiceError(error, "myService", { step: "insert", critical: "true" });
        expect(Sentry.captureException).toHaveBeenCalledWith(error, {
            tags: { service: "myService", step: "insert", critical: "true" }
        });
    });

    it("handles plain string error correctly", () => {
        captureServiceError("Simply passing a string", "myService");
        expect(Sentry.captureException).toHaveBeenCalledWith("Simply passing a string", {
            tags: { service: "myService" }
        });
    });

    it("handles undefined extras silently applying only service", () => {
        const error = new Error("Test missing extras");
        captureServiceError(error, "myService", undefined);
        expect(Sentry.captureException).toHaveBeenCalledWith(error, {
            tags: { service: "myService" }
        });
    });
});
