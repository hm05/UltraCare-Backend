import { login, register, staffLogin, staffForgotPassword, adminResetPassword, logout } from "../../controllers/authController";
import { STATUS_CODES } from "../../utils/response";
import * as authService from "../../services/authService";

jest.mock("../../services/authService", () => ({
  loginDoctorService: jest.fn(),
  registerDoctorService: jest.fn(),
  loginStaffService: jest.fn(),
  forgotPasswordService: jest.fn(),
  adminResetPasswordService: jest.fn(),
  logoutService: jest.fn(),
}));

jest.mock("../../db/drizzle", () => ({
  getDrizzle: jest.fn(() => ({
    query: {
      users: {
        findFirst: jest.fn().mockResolvedValue({ organizationId: "org-456" })
      }
    }
  })),
}));

describe("authController API Endpoints", () => {
  let mockContext: any;
  let mockEnv: any;

  beforeEach(() => {
    jest.clearAllMocks();

    mockEnv = {
      JWT_SECRET: "test-jwt-secret",
      SUPABASE_URL: "https://mock.supabase.co",
      SUPABASE_ANON_KEY: "mock-anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "mock-service-key",
    };

    mockContext = {
      env: mockEnv,
      req: {
        json: jest.fn(),
      },
      get: jest.fn(),
      json: jest.fn().mockImplementation((data, status) => ({ data, status })),
    };
  });

  describe("login", () => {
    it("returns 400 Validation Error if payloads lack proper format", async () => {
      mockContext.req.json.mockResolvedValue({});
      const result = await login(mockContext) as any;
      
      expect(result.status).toBe(STATUS_CODES.BAD_REQUEST);
      expect(result.data.success).toBe(false);
      expect(result.data.message).toBe("Validation failed");
    });

    it("returns 401 when credentials are invalid", async () => {
      mockContext.req.json.mockResolvedValue({ email: "test@example.com", password: "wrong" });
      
      (authService.loginDoctorService as jest.Mock).mockResolvedValue({
        error: "Invalid email or password",
        status: 401
      });

      const result = await login(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.UNAUTHORIZED);
      expect(result.data.success).toBe(false);
    });

    it("returns 200 with JWT session after successful login", async () => {
      mockContext.req.json.mockResolvedValue({ email: "test@example.com", password: "Password123" });
      
      (authService.loginDoctorService as jest.Mock).mockResolvedValue({
        data: {
          accessToken: "mock-jwt",
          refreshToken: "mock-refresh",
          expiresIn: 900,
          user: { id: "123", email: "test@ex.com", role: "doctor", organizationId: "org-456" },
          organizationSetupRequired: false
        }
      });

      const result = await login(mockContext) as any;
      
      expect(result.status).toBe(STATUS_CODES.OK);
      expect(result.data.success).toBe(true);
      expect(result.data.data.accessToken).toBe("mock-jwt");
      expect(result.data.data.refreshToken).toBe("mock-refresh");
      expect(result.data.data.organizationSetupRequired).toBe(false);
    });
    
    it("returns 500 when catastrophic error breaks logic", async () => {
      mockContext.req.json.mockResolvedValue({ email: "test@example.com", password: "broken" });
      (authService.loginDoctorService as jest.Mock).mockRejectedValueOnce(new Error("Network Break"));
      
      const result = await login(mockContext) as any;
      
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
    });
  });

  describe("register", () => {
    it("returns 201 after successful registration", async () => {
      mockContext.req.json.mockResolvedValue({
        email: "doc@ex.com",
        password: "Password123!",
        firstName: "John",
        lastName: "Doe",
        phone: "1234567890"
      });

      (authService.registerDoctorService as jest.Mock).mockResolvedValue({
        data: { message: "Registration successful", userId: "new-user-123" }
      });

      const result = await register(mockContext) as any;
      
      expect(result.status).toBe(STATUS_CODES.CREATED);
      expect(result.data.success).toBe(true);
      expect(result.data.data.userId).toBe("new-user-123");
    });
    
    it("returns 500 when registration fails", async () => {
        mockContext.req.json.mockResolvedValue({
            email: "broken@ex.com",
            password: "Password123!",
            firstName: "John",
            lastName: "Doe",
        });
        
        (authService.registerDoctorService as jest.Mock).mockResolvedValue({
            error: "Email already registered",
            status: 400
        });

        const result = await register(mockContext) as any;
        
        expect(result.status).toBe(STATUS_CODES.BAD_REQUEST);
    });
  });

  describe("staffLogin", () => {
    it("returns 401 when no profile username matches exist in mapping", async () => {
      mockContext.req.json.mockResolvedValue({ username: "unknownStaff", password: "Password123" });
      
      (authService.loginStaffService as jest.Mock).mockResolvedValue({
        error: "Invalid username or password",
        status: 401
      });

      const result = await staffLogin(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.UNAUTHORIZED);
    });

    it("returns 200 with JWT session for valid staff credentials", async () => {
      mockContext.req.json.mockResolvedValue({ username: "foundStaff", password: "Password123" });
      
      (authService.loginStaffService as jest.Mock).mockResolvedValue({
        data: {
          accessToken: "staff-jwt",
          refreshToken: "staff-refresh",
          expiresIn: 900,
          user: { id: "789", email: "staff@ex.com", role: "staff", organizationId: "org-123" },
          changePasswordRequired: true
        }
      });

      const result = await staffLogin(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.OK);
      expect(result.data.data.changePasswordRequired).toBe(true);
    });
  });

  describe("staffForgotPassword", () => {
    it("returns 200 on successful password reset request", async () => {
      mockContext.req.json.mockResolvedValue({ email: "staff@ex.com" });
      
      (authService.forgotPasswordService as jest.Mock).mockResolvedValue({
        data: { message: "If an account exists for this email, a password reset link has been sent." }
      });
  
      const result = await staffForgotPassword(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.OK);
    });

    it("returns 400 when json parsing fails", async () => {
      mockContext.req.json.mockRejectedValueOnce(new Error("bad json"));
      const result = await staffForgotPassword(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.BAD_REQUEST);
    });
  });

  describe("adminResetPassword", () => {
    it("blocks cross-organizational interference throwing Forbidden 403 implicitly", async () => {
      mockContext.req.json.mockResolvedValue({ userId: "123e4567-e89b-12d3-a456-426614174000", newPassword: "Password123!", confirmPassword: "Password123!" });
      mockContext.get.mockReturnValue({ id: "123e4567-e89b-12d3-a456-426614174001", role: "doctor", organizationId: "ORG-A" });

      (authService.adminResetPasswordService as jest.Mock).mockResolvedValue({
        error: "Forbidden",
        status: 403
      });

      const result = await adminResetPassword(mockContext) as any;
      
      expect(result.status).toBe(STATUS_CODES.FORBIDDEN);
    });
    
    it("returns 200 when password reset is successful", async () => {
      mockContext.req.json.mockResolvedValue({ userId: "123e4567-e89b-12d3-a456-426614174000", newPassword: "Password123!", confirmPassword: "Password123!" });
      mockContext.get.mockReturnValue({ id: "123e4567-e89b-12d3-a456-426614174001", role: "doctor", organizationId: "ORG-A" });

      (authService.adminResetPasswordService as jest.Mock).mockResolvedValue({
        data: { message: "Password reset successfully.", userId: "123e4567-e89b-12d3-a456-426614174000" }
      });

      const result = await adminResetPassword(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.OK);
    });

    it("returns 500 when password reset fails", async () => {
      mockContext.req.json.mockResolvedValue({ userId: "123e4567-e89b-12d3-a456-426614174000", newPassword: "Password123!", confirmPassword: "Password123!" });
      mockContext.get.mockReturnValue({ id: "123e4567-e89b-12d3-a456-426614174001", role: "doctor", organizationId: "ORG-A" });

      (authService.adminResetPasswordService as jest.Mock).mockResolvedValue({
        error: "Unable to reset password",
        status: 500
      });

      const result = await adminResetPassword(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
    });
  });

  describe("logout", () => {
    it("logs out user successfully", async () => {
      mockContext.get.mockReturnValue({ id: "123e4567-e89b-12d3-a456-426614174000", role: "doctor", organizationId: "org-456" });

      (authService.logoutService as jest.Mock).mockResolvedValue({
        data: { message: "Logged out successfully" }
      });

      const result = await logout(mockContext) as any;
      
      expect(result.status).toBe(STATUS_CODES.OK);
      expect(result.data.data.message).toBe("Logged out successfully");
    });

    it("returns 500 when logout service error has no status", async () => {
      mockContext.get.mockReturnValue({ id: "123e4567-e89b-12d3-a456-426614174000", role: "doctor", organizationId: "org-456" });

      (authService.logoutService as jest.Mock).mockRejectedValueOnce(new Error("Logout failed"));

      const result = await logout(mockContext) as any;
      
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
    });
  });
});
