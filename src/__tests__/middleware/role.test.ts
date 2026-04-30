import { doctorOnly, staffOnly } from "../../middleware/role";

describe("Role-based Access Control Middleware", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const createMockContext = (user?: { id: string; role: string; organizationId: string | null }) => ({
    get: jest.fn((key: string) => {
      if (key === "user" && user) {
        return user;
      }
      return undefined;
    }),
    env: {},
    json: jest.fn((data: any, status: number) => ({ data, status })),
  });

  const mockNext = jest.fn().mockResolvedValue(undefined);

  describe("doctorOnly middleware", () => {
    it("allows doctors to access doctor-only routes", async () => {
      const ctx = createMockContext({ id: "user-123", role: "doctor", organizationId: "org-456" }) as any;
      await doctorOnly(ctx, mockNext);

      expect(ctx.get).toHaveBeenCalledWith("user");
      expect(mockNext).toHaveBeenCalled();
    });

    it("allows admins to access doctor-only routes", async () => {
      const ctx = createMockContext({ id: "user-456", role: "admin", organizationId: "org-456" }) as any;
      await doctorOnly(ctx, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it("blocks staff from accessing doctor-only routes", async () => {
      const ctx = createMockContext({ id: "user-789", role: "staff", organizationId: "org-456" }) as any;
      const result = await doctorOnly(ctx, mockNext);

      expect(result).toEqual({ data: { error: "Forbidden" }, status: 403 });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("blocks users with no role from accessing doctor-only routes", async () => {
      const ctx = createMockContext({ id: "user-999", role: "unknown", organizationId: null }) as any;
      const result = await doctorOnly(ctx, mockNext);

      expect(result).toEqual({ data: { error: "Forbidden" }, status: 403 });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("blocks unauthenticated users (no user in context)", async () => {
      const ctx = createMockContext(undefined) as any;
      const result = await doctorOnly(ctx, mockNext);

      expect(result).toEqual({ data: { error: "Unauthorized" }, status: 401 });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe("staffOnly middleware", () => {
    it("allows staff to access staff-only routes", async () => {
      const ctx = createMockContext({ id: "user-staff-123", role: "staff", organizationId: "org-456" }) as any;
      await staffOnly(ctx, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it("blocks doctors from accessing staff-only routes", async () => {
      const ctx = createMockContext({ id: "user-doc-456", role: "doctor", organizationId: "org-456" }) as any;
      const result = await staffOnly(ctx, mockNext);

      expect(result).toEqual({ data: { error: "Forbidden" }, status: 403 });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("blocks admins from accessing staff-only routes", async () => {
      const ctx = createMockContext({ id: "user-admin-789", role: "admin", organizationId: "org-456" }) as any;
      const result = await staffOnly(ctx, mockNext);

      expect(result).toEqual({ data: { error: "Forbidden" }, status: 403 });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("blocks users with no role from accessing staff-only routes", async () => {
      const ctx = createMockContext({ id: "user-no-role", role: "unknown", organizationId: null }) as any;
      const result = await staffOnly(ctx, mockNext);

      expect(result).toEqual({ data: { error: "Forbidden" }, status: 403 });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("blocks unauthenticated users (no user in context)", async () => {
      const ctx = createMockContext(undefined) as any;
      const result = await staffOnly(ctx, mockNext);

      expect(result).toEqual({ data: { error: "Unauthorized" }, status: 401 });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });
});