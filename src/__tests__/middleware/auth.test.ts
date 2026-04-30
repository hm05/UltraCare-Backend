import { authMiddleware } from "../../middleware/auth";
import { verifyAccessToken } from "../../utils/crypto";
import * as Sentry from "@sentry/cloudflare";

jest.mock("../../utils/crypto", () => ({
  verifyAccessToken: jest.fn(),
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
    env: {
      JWT_SECRET: "test-secret-key",
    },
    set: jest.fn(),
    json: jest.fn((data: any, status: number) => ({ data, status })),
  });

  const mockNext = jest.fn();

  it("allows request with valid Bearer token", async () => {
    (verifyAccessToken as jest.Mock).mockResolvedValue({
      sub: "user-123",
      role: "doctor",
      orgId: "org-456",
    });

    const ctx = createMockContext("Bearer valid-token") as any;
    await authMiddleware(ctx, mockNext);

    expect(ctx.req.header).toHaveBeenCalledWith("Authorization");
    expect(verifyAccessToken).toHaveBeenCalledWith("valid-token", "test-secret-key");
    expect(ctx.set).toHaveBeenCalledWith("user", {
      id: "user-123",
      role: "doctor",
      organizationId: "org-456",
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
    (verifyAccessToken as jest.Mock).mockResolvedValue(null);

    const ctx = createMockContext("Bearer invalid-token") as any;
    const result = await authMiddleware(ctx, mockNext);

    expect(result).toEqual({
      data: { error: "Invalid or expired token" },
      status: 401,
    });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it("blocks request with expired token", async () => {
    (verifyAccessToken as jest.Mock).mockResolvedValue(null);

    const ctx = createMockContext("Bearer expired-token") as any;
    const result = await authMiddleware(ctx, mockNext);

    expect(result).toEqual({
      data: { error: "Invalid or expired token" },
      status: 401,
    });
    expect(mockNext).not.toHaveBeenCalled();
  });

  it("strips 'Bearer ' prefix correctly from token", async () => {
    (verifyAccessToken as jest.Mock).mockResolvedValue({
      sub: "user-456",
      role: "staff",
      orgId: null,
    });

    const ctx = createMockContext("Bearer token-with-multiple-parts") as any;
    await authMiddleware(ctx, mockNext);

    expect(verifyAccessToken).toHaveBeenCalledWith(
      "token-with-multiple-parts",
      "test-secret-key"
    );
    expect(ctx.set).toHaveBeenCalledWith("user", {
      id: "user-456",
      role: "staff",
      organizationId: null,
    });
  });

  it("handles Authorization header with extra whitespace", async () => {
    (verifyAccessToken as jest.Mock).mockResolvedValue({
      sub: "user-789",
      role: "doctor",
      orgId: "org-123",
    });

    const ctx = createMockContext("Bearer   token-with-spaces  ") as any;
    await authMiddleware(ctx, mockNext);

    expect(verifyAccessToken).toHaveBeenCalledWith(
      "  token-with-spaces  ",
      "test-secret-key"
    );
  });
});