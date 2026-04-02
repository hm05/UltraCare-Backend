import { login, register, staffLogin, staffForgotPassword, adminResetPassword, logout } from "../../controllers/authController";
const { mockSupabaseClient, mockSupabaseQuery } = require("../../__mocks__/@supabase/supabase-js"); 
import { STATUS_CODES } from "../../utils/response";
import * as authService from "../../services/authService";

// Force jest to natively mock Supabase through our __mocks__ directory
jest.mock("@supabase/supabase-js");

describe("authController API Endpoints", () => {
  let mockContext: any;
  let mockEnv: any;

  beforeEach(() => {
    jest.clearAllMocks();

    mockEnv = {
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

    it("returns 401 when Supabase directly rejects credential authorization", async () => {
      mockContext.req.json.mockResolvedValue({ email: "test@example.com", password: "wrong" });
      
      // Simulate Supabase declining auth natively
      mockSupabaseClient.auth.signInWithPassword.mockResolvedValue({
        data: null,
        error: { message: "Invalid login credentials" }
      });

      const result = await login(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.UNAUTHORIZED);
      expect(result.data.success).toBe(false);
    });

    it("returns 200 with JWT session after traversing loginService fetching profiles successfully", async () => {
      mockContext.req.json.mockResolvedValue({ email: "test@example.com", password: "Password123" });
      
      mockSupabaseClient.auth.signInWithPassword.mockResolvedValue({
        data: { session: { access_token: "mock-jwt", expires_in: 3600 }, user: { id: "123", email: "test@ex.com" } },
        error: null
      });

      // loginService chain reads from "profiles" next
      mockSupabaseQuery.single.mockResolvedValue({
        data: { id: "123", role: "doctor", organization_id: "org-456" },
        error: null
      });

      const result = await login(mockContext) as any;
      
      expect(result.status).toBe(STATUS_CODES.OK);
      expect(result.data.success).toBe(true);
      expect(result.data.data.accessToken).toBe("mock-jwt");
      expect(result.data.data.organizationSetupRequired).toBe(false);
    });
    
    it("returns 500 when catastrophic error breaks logic", async () => {
      mockContext.req.json.mockResolvedValue({ email: "test@example.com", password: "broken" });
      mockSupabaseClient.auth.signInWithPassword.mockRejectedValueOnce(new Error("Network Break"));
      const result = await login(mockContext) as any;
      
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
    });
  });

  describe("register", () => {
    it("safely generates a user pushing admin insertions smoothly returning 201", async () => {
      mockContext.req.json.mockResolvedValue({
        email: "doc@ex.com",
        password: "Password123!",
        firstName: "John",
        lastName: "Doe",
        phone: "1234567890" // optional
      });

      // Mock Auth creation
      mockSupabaseClient.auth.signUp.mockResolvedValue({
        data: { user: { id: "new-user-123" } },
        error: null
      });
      // Mock profile insert completing (status: no error)
      mockSupabaseQuery.insert.mockResolvedValue({ error: null });

      const result = await register(mockContext) as any;
      
      expect(result.status).toBe(STATUS_CODES.CREATED);
      expect(result.data.success).toBe(true);
      expect(result.data.data.userId).toBe("new-user-123");
    });
    
    it("rolls back creating returning 500 if profile insert critically rejects", async () => {
        mockContext.req.json.mockResolvedValue({
            email: "broken@ex.com",
            password: "Password123!",
            firstName: "John",
            lastName: "Doe",
        });
        mockSupabaseClient.auth.signUp.mockResolvedValue({
            data: { user: { id: "temp-user" } }, error: null
        });
        mockSupabaseQuery.insert.mockResolvedValue({ error: new Error("Foreign Key Violation") });

        const result = await register(mockContext) as any;
        
        expect(mockSupabaseClient.auth.admin.deleteUser).toHaveBeenCalledWith("temp-user");
        expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
    });
  });

  describe("staffLogin", () => {
    it("rejects 401 when no profile username matches exist in mapping", async () => {
      mockContext.req.json.mockResolvedValue({ username: "unknownStaff", password: "Password123" });
      mockSupabaseQuery.eq.mockReturnValueOnce(mockSupabaseQuery).mockResolvedValueOnce({ data: [], error: null });

      const result = await staffLogin(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.UNAUTHORIZED);
    });

    it("verifies staff username to email conversion successfully", async () => {
      mockContext.req.json.mockResolvedValue({ username: "foundStaff", password: "Password123" });
      
      // Array mapped for resolving staff multiple profiles mapping loop
      mockSupabaseQuery.eq.mockReturnValueOnce(mockSupabaseQuery).mockResolvedValueOnce({
          data: [{ email: "hidden@ex.com", role: "staff", change_password_on_login: true }],
          error: null
      });

      mockSupabaseClient.auth.signInWithPassword.mockResolvedValueOnce({
          data: { session: { access_token: "staff-jwt" }, user: { id: "789" } }, error: null
      });

      const result = await staffLogin(mockContext) as any;
      expect(result.data.data.changePasswordRequired).toBe(true);
    });
  });

  describe("staffForgotPassword", () => {
    it("translates successful admin link generation exactly back to User format", async () => {
      mockContext.req.json.mockResolvedValue({ email: "staff@ex.com" });
      
      mockSupabaseClient.auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
  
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
      mockContext.get.mockReturnValue({ id: "123e4567-e89b-12d3-a456-426614174001" });

      // Return mismatched organizations!
      mockSupabaseQuery.single.mockResolvedValueOnce({ data: { organization_id: "ORG-A" } })
                              .mockResolvedValueOnce({ data: { organization_id: "ORG-B" } });

      const result = await adminResetPassword(mockContext) as any;
      
      expect(result.status).toBe(STATUS_CODES.FORBIDDEN);
    });
    
    it("processes matching requests directly out via auth.admin.updateUserById", async () => {
      mockContext.req.json.mockResolvedValue({ userId: "123e4567-e89b-12d3-a456-426614174000", newPassword: "Password123!", confirmPassword: "Password123!" });
      mockContext.get.mockReturnValue({ id: "123e4567-e89b-12d3-a456-426614174001" });

      // Match orgs
      mockSupabaseQuery.single.mockResolvedValue({ data: { organization_id: "ORG-A" } });
      
      mockSupabaseClient.auth.admin.updateUserById.mockResolvedValueOnce({ data: { user: { id: "123e4567-e89b-12d3-a456-426614174000" } }, error: null });

      const result = await adminResetPassword(mockContext) as any;
      
      expect(result.status).toBe(STATUS_CODES.OK);
      expect(result.data.data.userId).toBe("123e4567-e89b-12d3-a456-426614174000");
    });

    it("returns 400 when json parsing fails", async () => {
      mockContext.req.json.mockRejectedValueOnce(new Error("bad json"));
      const result = await adminResetPassword(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.BAD_REQUEST);
    });
  });

  describe("logout", () => {
    it("drains profile information and actively registers outbound logged_out records into activity_logs sequentially", async () => {
        mockContext.get.mockReturnValue({ id: "current-user" });

        mockSupabaseQuery.single.mockResolvedValue({ data: { organization_id: "org-1" } });
        
        mockSupabaseClient.auth.admin.signOut.mockResolvedValue({ error: null });
        mockSupabaseQuery.insert.mockResolvedValue({ error: null });

        const result = await logout(mockContext) as any;
        
        // Ensure signOut is explicitly fired locally
        expect(mockSupabaseClient.auth.admin.signOut).toHaveBeenCalledWith("current-user");
        expect(mockSupabaseQuery.insert).toHaveBeenCalled(); // Trigger activity_logs!
        expect(result.status).toBe(STATUS_CODES.OK);
    });

    it("returns 500 when logout service fails", async () => {
        mockContext.get.mockReturnValue({ id: "current-user" });
        mockSupabaseQuery.single.mockResolvedValue({ data: { organization_id: "org-1" } });

        mockSupabaseClient.auth.admin.signOut.mockResolvedValue({ error: new Error("signout failed") });

        const result = await logout(mockContext) as any;
        expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
    });

      it("passes null organization id when profile lookup returns no organization", async () => {
        mockContext.get.mockReturnValue({ id: "current-user" });
        mockSupabaseQuery.single.mockResolvedValue({ data: null });
        mockSupabaseClient.auth.admin.signOut.mockResolvedValue({ error: null });
        mockSupabaseQuery.insert.mockResolvedValue({ error: null });

        const result = await logout(mockContext) as any;
        expect(result.status).toBe(STATUS_CODES.OK);
      });

      it("falls back to 500 when logout service error has no status", async () => {
        mockContext.get.mockReturnValue({ id: "current-user" });
        mockSupabaseQuery.single.mockResolvedValue({ data: { organization_id: "org-1" } });
        const spy = jest.spyOn(authService, "logoutService").mockResolvedValue({ error: "failed" } as any);

        const result = await logout(mockContext) as any;
        expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
        spy.mockRestore();
      });
  });

  describe("json parser fallback branches", () => {
    it("login returns 400 when json parsing fails", async () => {
      mockContext.req.json.mockRejectedValueOnce(new Error("bad json"));
      const result = await login(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.BAD_REQUEST);
    });

    it("register returns 400 when json parsing fails", async () => {
      mockContext.req.json.mockRejectedValueOnce(new Error("bad json"));
      const result = await register(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.BAD_REQUEST);
    });

    it("staffLogin returns 400 when json parsing fails", async () => {
      mockContext.req.json.mockRejectedValueOnce(new Error("bad json"));
      const result = await staffLogin(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.BAD_REQUEST);
    });
  });

  describe("service error fallback branches", () => {
    it("login falls back to 500 when service error has no status", async () => {
      mockContext.req.json.mockResolvedValue({ email: "test@example.com", password: "Password123" });
      const spy = jest.spyOn(authService, "loginDoctorService").mockResolvedValue({ error: "failed" } as any);

      const result = await login(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
      spy.mockRestore();
    });

    it("register falls back to 500 when service error has no status", async () => {
      mockContext.req.json.mockResolvedValue({
        email: "doc@ex.com",
        password: "Password123!",
        firstName: "John",
        lastName: "Doe",
      });
      const spy = jest.spyOn(authService, "registerDoctorService").mockResolvedValue({ error: "failed" } as any);

      const result = await register(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
      spy.mockRestore();
    });

    it("staffLogin falls back to 500 when service error has no status", async () => {
      mockContext.req.json.mockResolvedValue({ username: "staff", password: "Password123" });
      const spy = jest.spyOn(authService, "loginStaffService").mockResolvedValue({ error: "failed" } as any);

      const result = await staffLogin(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
      spy.mockRestore();
    });

    it("staffForgotPassword falls back to 500 when service error has no status", async () => {
      mockContext.req.json.mockResolvedValue({ email: "staff@ex.com" });
      const spy = jest.spyOn(authService, "forgotPasswordService").mockResolvedValue({ error: "failed" } as any);

      const result = await staffForgotPassword(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
      spy.mockRestore();
    });

    it("adminResetPassword falls back to 500 when service error has no status", async () => {
      mockContext.req.json.mockResolvedValue({
        userId: "123e4567-e89b-12d3-a456-426614174000",
        newPassword: "Password123!",
        confirmPassword: "Password123!",
      });
      mockContext.get.mockReturnValue({ id: "123e4567-e89b-12d3-a456-426614174001" });
      const spy = jest.spyOn(authService, "adminResetPasswordService").mockResolvedValue({ error: "failed" } as any);

      const result = await adminResetPassword(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
      spy.mockRestore();
    });

    it("register returns 500 when service throws", async () => {
      mockContext.req.json.mockResolvedValue({
        email: "doc@ex.com",
        password: "Password123!",
        firstName: "John",
        lastName: "Doe",
      });
      jest.spyOn(authService, "registerDoctorService")
        .mockRejectedValueOnce(new Error("unexpected crash"));
      const result = await register(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
      expect(result.data.success).toBe(false);
    });

    it("staffLogin returns 500 when service throws", async () => {
      mockContext.req.json.mockResolvedValue({ username: "staff", password: "Password123" });
      jest.spyOn(authService, "loginStaffService")
        .mockRejectedValueOnce(new Error("unexpected crash"));
      const result = await staffLogin(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
      expect(result.data.success).toBe(false);
    });

    it("login returns 500 when service throws", async () => {
      mockContext.req.json.mockResolvedValue({ email: "test@example.com", password: "Password123" });
      jest.spyOn(authService, "loginDoctorService")
        .mockRejectedValueOnce(new Error("unexpected crash"));
      const result = await login(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
      expect(result.data.success).toBe(false);
    });

    it("staffForgotPassword returns 500 when service throws", async () => {
      mockContext.req.json.mockResolvedValue({ email: "staff@ex.com" });
      jest.spyOn(authService, "forgotPasswordService")
        .mockRejectedValueOnce(new Error("unexpected crash"));
      const result = await staffForgotPassword(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
      expect(result.data.success).toBe(false);
    });

    it("adminResetPassword returns 500 when service throws", async () => {
      mockContext.req.json.mockResolvedValue({
        userId: "123e4567-e89b-12d3-a456-426614174000",
        newPassword: "Password123!",
        confirmPassword: "Password123!",
      });
      mockContext.get.mockReturnValue({ id: "123e4567-e89b-12d3-a456-426614174001" });
      jest.spyOn(authService, "adminResetPasswordService")
        .mockRejectedValueOnce(new Error("unexpected crash"));
      const result = await adminResetPassword(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
      expect(result.data.success).toBe(false);
    });

    it("logout returns 500 when service throws", async () => {
      mockContext.get.mockReturnValue({ id: "current-user" });
      jest.spyOn(authService, "logoutService")
        .mockRejectedValueOnce(new Error("unexpected crash"));
      const result = await logout(mockContext) as any;
      expect(result.status).toBe(STATUS_CODES.INTERNAL_SERVER_ERROR);
      expect(result.data.success).toBe(false);
    });
  });
});
