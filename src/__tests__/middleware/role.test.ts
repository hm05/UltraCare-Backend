import { doctorOnly, staffOnly } from "../../middleware/role";
import { getSupabaseAdmin } from "../../db";
import type { AppBindings } from "../../types/app";

jest.mock("../../db", () => ({
  getSupabaseAdmin: jest.fn(),
}));

describe("Role-based Access Control Middleware", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const createMockContext = (userId?: string, role?: string | null) => ({
    get: jest.fn((key: string) => {
      if (key === "user" && userId) {
        return { id: userId, email: "test@example.com" };
      }
      return undefined;
    }),
    env: {},
    json: jest.fn((data: any, status: number) => ({ data, status })),
  });

  const mockNext = jest.fn().mockResolvedValue(undefined);

  describe("doctorOnly middleware", () => {
    it("allows doctors to access doctor-only routes", async () => {
      const mockSupabaseClient = {
        from: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { role: "doctor" },
          error: null,
        }),
      };

      (getSupabaseAdmin as jest.Mock).mockReturnValue(mockSupabaseClient);

      const ctx = createMockContext("user-123", "doctor") as any;
      await doctorOnly(ctx, mockNext);

      expect(ctx.get).toHaveBeenCalledWith("user");
      expect(mockSupabaseClient.from).toHaveBeenCalledWith("profiles");
      expect(mockSupabaseClient.select).toHaveBeenCalledWith("role");
      expect(mockSupabaseClient.eq).toHaveBeenCalledWith("id", "user-123");
      expect(mockNext).toHaveBeenCalled();
    });

    it("allows admins to access doctor-only routes", async () => {
      const mockSupabaseClient = {
        from: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { role: "admin" },
          error: null,
        }),
      };

      (getSupabaseAdmin as jest.Mock).mockReturnValue(mockSupabaseClient);

      const ctx = createMockContext("user-456", "admin") as any;
      const result = await doctorOnly(ctx, mockNext);

      expect(result).toBeUndefined();
      expect(mockNext).toHaveBeenCalled();
    });

    it("blocks staff from accessing doctor-only routes", async () => {
      const mockSupabaseClient = {
        from: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { role: "staff" },
          error: null,
        }),
      };

      (getSupabaseAdmin as jest.Mock).mockReturnValue(mockSupabaseClient);

      const ctx = createMockContext("user-789", "staff") as any;
      const result = await doctorOnly(ctx, mockNext);

      expect(result).toEqual({ data: { error: "Forbidden" }, status: 403 });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("blocks users with no role from accessing doctor-only routes", async () => {
      const mockSupabaseClient = {
        from: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { role: null },
          error: null,
        }),
      };

      (getSupabaseAdmin as jest.Mock).mockReturnValue(mockSupabaseClient);

      const ctx = createMockContext("user-999", null) as any;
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

    it("returns 500 when Supabase query fails", async () => {
      const mockSupabaseClient = {
        from: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: null,
          error: { message: "Database connection failed" },
        }),
      };

      (getSupabaseAdmin as jest.Mock).mockReturnValue(mockSupabaseClient);

      const ctx = createMockContext("user-123", "doctor") as any;
      const result = await doctorOnly(ctx, mockNext);

      expect(result).toEqual({
        data: { error: "Unable to verify permissions" },
        status: 500,
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("handles Supabase throwing an error", async () => {
      const mockSupabaseClient = {
        from: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockRejectedValue(new Error("Network error")),
      };

      (getSupabaseAdmin as jest.Mock).mockReturnValue(mockSupabaseClient);

      const ctx = createMockContext("user-123", "doctor") as any;

      await expect(async () => {
        await doctorOnly(ctx, mockNext);
      }).rejects.toThrow("Network error");

      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe("staffOnly middleware", () => {
    it("allows staff to access staff-only routes", async () => {
      const mockSupabaseClient = {
        from: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { role: "staff" },
          error: null,
        }),
      };

      (getSupabaseAdmin as jest.Mock).mockReturnValue(mockSupabaseClient);

      const ctx = createMockContext("user-staff-123", "staff") as any;
      await staffOnly(ctx, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it("blocks doctors from accessing staff-only routes", async () => {
      const mockSupabaseClient = {
        from: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { role: "doctor" },
          error: null,
        }),
      };

      (getSupabaseAdmin as jest.Mock).mockReturnValue(mockSupabaseClient);

      const ctx = createMockContext("user-doc-456", "doctor") as any;
      const result = await staffOnly(ctx, mockNext);

      expect(result).toEqual({ data: { error: "Forbidden" }, status: 403 });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("blocks admins from accessing staff-only routes", async () => {
      const mockSupabaseClient = {
        from: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { role: "admin" },
          error: null,
        }),
      };

      (getSupabaseAdmin as jest.Mock).mockReturnValue(mockSupabaseClient);

      const ctx = createMockContext("user-admin-789", "admin") as any;
      const result = await staffOnly(ctx, mockNext);

      expect(result).toEqual({ data: { error: "Forbidden" }, status: 403 });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("blocks users with no role from accessing staff-only routes", async () => {
      const mockSupabaseClient = {
        from: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: { role: null },
          error: null,
        }),
      };

      (getSupabaseAdmin as jest.Mock).mockReturnValue(mockSupabaseClient);

      const ctx = createMockContext("user-no-role", null) as any;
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

    it("returns 500 when Supabase query fails", async () => {
      const mockSupabaseClient = {
        from: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({
          data: null,
          error: { message: "Query timeout" },
        }),
      };

      (getSupabaseAdmin as jest.Mock).mockReturnValue(mockSupabaseClient);

      const ctx = createMockContext("user-staff", "staff") as any;
      const result = await staffOnly(ctx, mockNext);

      expect(result).toEqual({
        data: { error: "Unable to verify permissions" },
        status: 500,
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it("handles Supabase throwing an error", async () => {
      const mockSupabaseClient = {
        from: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest
          .fn()
          .mockRejectedValue(new Error("Connection refused")),
      };

      (getSupabaseAdmin as jest.Mock).mockReturnValue(mockSupabaseClient);

      const ctx = createMockContext("user-staff", "staff") as any;

      await expect(async () => {
        await staffOnly(ctx, mockNext);
      }).rejects.toThrow("Connection refused");

      expect(mockNext).not.toHaveBeenCalled();
    });
  });
});
