import { authMiddleware } from "../../middleware/auth";
import { getSupabase } from "../../db";
import * as Sentry from "@sentry/cloudflare";

jest.mock("../../db", () => ({
  getSupabase: jest.fn(),
}));

jest.mock("@sentry/cloudflare", () => ({
  setUser: jest.fn(),
}));

describe("authMiddleware", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const createMockContext = (authHeader?: string) => ({
    req: {
      header: jest.fn((name: string) => {
        if (name === "Authorization") return authHeader;
        return undefined;
      }),
    },
    env: {},
    set: jest.fn(),
    json: jest.fn((data: any, status: number) => ({ data, status })),
  });

  const mockNext = jest.fn();

  it("allows request with valid Bearer token", async () => {
    const mockSupabaseClient = {
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: { user: { id: "user-123", email: "test@example.com" } },
          error: null,
        }),
      },
    };

    (getSupabase as jest.Mock).mockReturnValue(mockSupabaseClient);

    const ctx = createMockContext("Bearer valid-token") as any;
    await authMiddleware(ctx, mockNext);

    expect(ctx.req.header).toHaveBeenCalledWith("Authorization");
    expect(mockSupabaseClient.auth.getUser).toHaveBeenCalledWith("valid-token");
    expect(ctx.set).toHaveBeenCalledWith("user", {
      id: "user-123",
      email: "test@example.com",
    });
    expect(Sentry.setUser).toHaveBeenCalledWith({ id: "user-123" });
    expect(mockNext).toHaveBeenCalled();
    expect(Sentry.setUser).toHaveBeenCalledWith(null);
  });

  it("blocks request without Authorization header", async () => {
    const ctx = createMockContext(undefined) as any;
    const result = await authMiddleware(ctx, mockNext);

    expect(result).toEqual({ data: { error: "Unauthorized" }, status: 401 });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it("blocks request with malformed Authorization header (no Bearer)", async () => {
    const ctx = createMockContext("Basic some-token") as any;
    const result = await authMiddleware(ctx, mockNext);

    expect(result).toEqual({ data: { error: "Unauthorized" }, status: 401 });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it("blocks request with invalid token", async () => {
    const mockSupabaseClient = {
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: { user: null },
          error: { message: "Invalid token" },
        }),
      },
    };

    (getSupabase as jest.Mock).mockReturnValue(mockSupabaseClient);

    const ctx = createMockContext("Bearer invalid-token") as any;
    const result = await authMiddleware(ctx, mockNext);

    expect(result).toEqual({
      data: { error: "Invalid or expired token" },
      status: 401,
    });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it("blocks request with expired token", async () => {
    const mockSupabaseClient = {
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: { user: null },
          error: { message: "Token has expired" },
        }),
      },
    };

    (getSupabase as jest.Mock).mockReturnValue(mockSupabaseClient);

    const ctx = createMockContext("Bearer expired-token") as any;
    const result = await authMiddleware(ctx, mockNext);

    expect(result).toEqual({
      data: { error: "Invalid or expired token" },
      status: 401,
    });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it("handles Supabase getUser throwing an error", async () => {
    const mockSupabaseClient = {
      auth: {
        getUser: jest.fn().mockRejectedValue(new Error("Network error")),
      },
    };

    (getSupabase as jest.Mock).mockReturnValue(mockSupabaseClient);

    const ctx = createMockContext("Bearer valid-token") as any;

    await expect(async () => {
      await authMiddleware(ctx, mockNext);
    }).rejects.toThrow("Network error");

    expect(mockNext).not.toHaveBeenCalled();
  });

  it("strips 'Bearer ' prefix correctly from token", async () => {
    const mockSupabaseClient = {
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: { user: { id: "user-456", email: "test2@example.com" } },
          error: null,
        }),
      },
    };

    (getSupabase as jest.Mock).mockReturnValue(mockSupabaseClient);

    const ctx = createMockContext("Bearer token-with-multiple-parts") as any;
    await authMiddleware(ctx, mockNext);

    expect(mockSupabaseClient.auth.getUser).toHaveBeenCalledWith(
      "token-with-multiple-parts"
    );
  });

  it("handles Authorization header with extra whitespace", async () => {
    const mockSupabaseClient = {
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: { user: { id: "user-789", email: "test3@example.com" } },
          error: null,
        }),
      },
    };

    (getSupabase as jest.Mock).mockReturnValue(mockSupabaseClient);

    const ctx = createMockContext("Bearer   token-with-spaces  ") as any;
    await authMiddleware(ctx, mockNext);

    expect(mockSupabaseClient.auth.getUser).toHaveBeenCalledWith(
      "  token-with-spaces  "
    );
  });
});
