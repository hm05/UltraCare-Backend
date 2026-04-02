import { applyUploadBodyLimit, configureGeneralBodyLimit } from "../../middleware/bodyLimitConfig";
import { bodyLimit } from "hono/body-limit";
import type { Hono } from "hono";
import type { AppBindings } from "../../types/app";

jest.mock("hono/body-limit", () => ({
  bodyLimit: jest.fn((options) => options),
}));

describe("Body Limit Configuration Middleware", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("applyUploadBodyLimit", () => {
    it("is defined and exported", () => {
      expect(applyUploadBodyLimit).toBeDefined();
    });

    it("has correct maxSize for uploads (25 MB)", () => {
      expect((applyUploadBodyLimit as any).maxSize).toBe(25 * 1024 * 1024);
    });

    it("returns error response 413 for oversized uploads", () => {
      const mockContext = {
        json: jest.fn((data: any, status: number) => ({ data, status })),
      };

      const result = (applyUploadBodyLimit as any).onError(mockContext as any);

      expect(mockContext.json).toHaveBeenCalledWith(
        { error: "Upload file too large. Maximum size is 25 MB." },
        413
      );
      expect(result).toEqual({
        data: { error: "Upload file too large. Maximum size is 25 MB." },
        status: 413,
      });
    });

    it("has error handler that is a function", () => {
      expect(typeof (applyUploadBodyLimit as any).onError).toBe("function");
    });
  });

  describe("configureGeneralBodyLimit", () => {
    it("is defined and exported as a function", () => {
      expect(configureGeneralBodyLimit).toBeDefined();
      expect(typeof configureGeneralBodyLimit).toBe("function");
    });

    it("calls app.use with correct path pattern", () => {
      const mockApp = {
        use: jest.fn(),
      } as unknown as Hono<AppBindings>;

      configureGeneralBodyLimit(mockApp);

      expect(mockApp.use).toHaveBeenCalledWith("/api/*", expect.any(Object));
    });

    it("creates bodyLimit middleware with correct maxSize (10 MB)", () => {
      const mockApp = {
        use: jest.fn(),
      } as unknown as Hono<AppBindings>;

      configureGeneralBodyLimit(mockApp);

      const middleware = (mockApp.use as jest.Mock).mock.calls[0][1];
      expect(middleware.maxSize).toBe(10 * 1024 * 1024);
    });

    it("returns error response 413 for oversized general requests", () => {
      const mockApp = {
        use: jest.fn(),
      } as unknown as Hono<AppBindings>;

      configureGeneralBodyLimit(mockApp);

      const middleware = (mockApp.use as jest.Mock).mock.calls[0][1];
      const mockContext = {
        json: jest.fn((data: any, status: number) => ({ data, status })),
      };

      const result = middleware.onError(mockContext as any);

      expect(mockContext.json).toHaveBeenCalledWith(
        { error: "Request body too large. Maximum size is 10 MB." },
        413
      );
      expect(result).toEqual({
        data: { error: "Request body too large. Maximum size is 10 MB." },
        status: 413,
      });
    });

    it("error handler for general limit is a function", () => {
      const mockApp = {
        use: jest.fn(),
      } as unknown as Hono<AppBindings>;

      configureGeneralBodyLimit(mockApp);

      const middleware = (mockApp.use as jest.Mock).mock.calls[0][1];
      expect(typeof middleware.onError).toBe("function");
    });

    it("creates different error messages for upload vs general", () => {
      const uploadContext = {
        json: jest.fn((data: any, status: number) => ({ data, status })),
      };
      (applyUploadBodyLimit as any).onError(uploadContext as any);

      expect(uploadContext.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.stringContaining("25 MB"),
        }),
        413
      );

      const mockApp = {
        use: jest.fn(),
      } as unknown as Hono<AppBindings>;
      configureGeneralBodyLimit(mockApp);

      const middleware = (mockApp.use as jest.Mock).mock.calls[0][1];
      const generalContext = {
        json: jest.fn((data: any, status: number) => ({ data, status })),
      };
      middleware.onError(generalContext as any);

      expect(generalContext.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.stringContaining("10 MB"),
        }),
        413
      );
    });

    it("uses correct path pattern for general API routes", () => {
      const mockApp = {
        use: jest.fn(),
      } as unknown as Hono<AppBindings>;

      configureGeneralBodyLimit(mockApp);

      const callArgs = (mockApp.use as jest.Mock).mock.calls[0];
      expect(callArgs[0]).toBe("/api/*");
      expect(typeof callArgs[1]).toBe("object");
    });
  });

  describe("Body limit size calculations", () => {
    it("upload limit is exactly 25 * 1024 * 1024 bytes", () => {
      expect((applyUploadBodyLimit as any).maxSize).toBe(25 * 1024 * 1024);
    });

    it("general limit is exactly 10 * 1024 * 1024 bytes", () => {
      const mockApp = {
        use: jest.fn(),
      } as unknown as Hono<AppBindings>;

      configureGeneralBodyLimit(mockApp);

      const middleware = (mockApp.use as jest.Mock).mock.calls[0][1];
      expect(middleware.maxSize).toBe(10 * 1024 * 1024);
    });

    it("upload limit is 2.5 times larger than general limit", () => {
      const mockApp = {
        use: jest.fn(),
      } as unknown as Hono<AppBindings>;

      configureGeneralBodyLimit(mockApp);

      const middleware = (mockApp.use as jest.Mock).mock.calls[0][1];
      
      expect((applyUploadBodyLimit as any).maxSize / middleware.maxSize).toBe(2.5);
    });
  });
});
