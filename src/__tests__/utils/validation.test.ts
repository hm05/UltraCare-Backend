import { validationError } from "../../utils/response";
import type { Context } from "hono";

describe("validationError", () => {
  it("returns the correct shape with success: false and status 400", () => {
    // Mock Hono Context
    const mockContext = {
      json: jest.fn().mockImplementation((data, status) => ({ data, status }))
    } as unknown as Context;

    const mockZodError = {
      flatten: () => ({
        fieldErrors: { email: ["Invalid email"] }
      })
    };

    const result = validationError(mockContext, mockZodError) as any;

    expect(mockContext.json).toHaveBeenCalledWith(
      {
        success: false,
        message: "Validation failed",
        error: JSON.stringify({ email: ["Invalid email"] })
      },
      400
    );
    expect(result.data.success).toBe(false);
    expect(result.status).toBe(400);
  });
});
