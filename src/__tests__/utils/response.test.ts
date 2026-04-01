import { successResponse, errorResponse, STATUS_CODES } from "../../utils/response";
import type { Context } from "hono";

describe("response utilities", () => {
  let mockContext: Context;

  beforeEach(() => {
    mockContext = {
      json: jest.fn().mockImplementation((data, status) => ({ data, status }))
    } as unknown as Context;
  });

  describe("sendResponse (direct call checks)", () => {
    it("custom status code is passed cleanly to c.json", () => {
      const { sendResponse } = require("../../utils/response");
      const result = sendResponse(mockContext, { success: true, message: "Custom", data: {} }, 204);
      expect(mockContext.json).toHaveBeenCalledWith(
        { success: true, message: "Custom", data: {} }, 
        204
      );
    });

    it("falls back exactly to STATUS_CODES.OK if statusCode variable is explicitly undefined", () => {
      const { sendResponse, STATUS_CODES } = require("../../utils/response");
      const result = sendResponse(mockContext, { success: true, message: "Fallback", data: {} }, undefined);
      expect(mockContext.json).toHaveBeenCalledWith(
        { success: true, message: "Fallback", data: {} }, 
        STATUS_CODES.OK
      );
    });
  });

  describe("successResponse", () => {
    it("returns { success: true, message, data } with correct status code", () => {
      const data = { id: 1 };
      const result = successResponse(mockContext, data, "Success message", STATUS_CODES.OK) as any;

      expect(mockContext.json).toHaveBeenCalledWith(
        { success: true, message: "Success message", data },
        STATUS_CODES.OK
      );
      expect(result.status).toBe(200);
    });

    it("uses default message 'Success' and status 200 when purely called with minimal args", () => {
      const { successResponse } = require("../../utils/response");
      successResponse(mockContext, { test: 1 });
      expect(mockContext.json).toHaveBeenCalledWith(
        { success: true, message: "Success", data: { test: 1 } },
        200
      );
    });
  });

  describe("errorResponse", () => {
    it("returns { success: false, message, error } with correct status code", () => {
      const error = new Error("Something broke");
      const result = errorResponse(mockContext, error, "Failed", STATUS_CODES.BAD_REQUEST) as any;

      expect(mockContext.json).toHaveBeenCalledWith(
        { success: false, message: "Failed", error: "Something broke" },
        STATUS_CODES.BAD_REQUEST
      );
      expect(result.status).toBe(400);
    });

    it("stringifies error gracefully if raw string is passed instead of Error object", () => {
      const { errorResponse } = require("../../utils/response");
      errorResponse(mockContext, "Pure string failure", "String failed", 401);
      expect(mockContext.json).toHaveBeenCalledWith(
        { success: false, message: "String failed", error: "Pure string failure" },
        401
      );
    });

    it("handles fallback defaults to 'An error occurred' and 500 automatically", () => {
      const { errorResponse } = require("../../utils/response");
      errorResponse(mockContext, new Error("Unexpected crash"));
      expect(mockContext.json).toHaveBeenCalledWith(
        { success: false, message: "An error occurred", error: "Unexpected crash" },
        500
      );
    });
  });

  describe("validationError standalone wrapper", () => {
    it("passes flattened fieldErrors as a direct JSON string inside the error attribute", () => {
      const { validationError } = require("../../utils/response");
      const mockZodError = {
        flatten: () => ({ fieldErrors: { password: ["Too short"] } })
      };
      validationError(mockContext, mockZodError);
      expect(mockContext.json).toHaveBeenCalledWith(
        { success: false, message: "Validation failed", error: '{"password":["Too short"]}' },
        400
      );
    });
  });

  describe("STATUS_CODES", () => {
    it("has the expected HTTP values", () => {
      expect(STATUS_CODES.OK).toBe(200);
      expect(STATUS_CODES.CREATED).toBe(201);
      expect(STATUS_CODES.BAD_REQUEST).toBe(400);
      expect(STATUS_CODES.INTERNAL_SERVER_ERROR).toBe(500);
    });
  });
});
