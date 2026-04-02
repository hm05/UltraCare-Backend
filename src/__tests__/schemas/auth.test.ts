import { loginSchema, registerSchema, staffLoginSchema, forgotPasswordSchema, resetPasswordSchema } from "../../schemas/auth";

describe("auth schemas", () => {
  describe("loginSchema", () => {
    it("passes with valid email + password", () => {
      const result = loginSchema.safeParse({
        email: "test@example.com",
        password: "password123"
      });
      expect(result.success).toBe(true);
    });

    it("fails with invalid email", () => {
      const result = loginSchema.safeParse({
        email: "invalid-email",
        password: "password123"
      });
      expect(result.success).toBe(false);
    });

    it("fails with empty password", () => {
      const result = loginSchema.safeParse({
        email: "test@example.com",
        password: ""
      });
      expect(result.success).toBe(false);
    });
  });

  describe("registerSchema", () => {
    it("passes with all required fields", () => {
      const result = registerSchema.safeParse({
        email: "test@example.com",
        password: "password123",
        firstName: "John",
        lastName: "Doe"
      });
      expect(result.success).toBe(true);
    });

    it("fails with password shorter than 8 chars", () => {
      const result = registerSchema.safeParse({
        email: "test@example.com",
        password: "pass",
        firstName: "John",
        lastName: "Doe"
      });
      expect(result.success).toBe(false);
    });

    it("fails with missing firstName", () => {
      const result = registerSchema.safeParse({
        email: "test@example.com",
        password: "password123",
        lastName: "Doe"
      });
      expect(result.success).toBe(false);
    });

    it("phone is optional (omitting it still passes)", () => {
      const result = registerSchema.safeParse({
        email: "test@example.com",
        password: "password123",
        firstName: "John",
        lastName: "Doe"
      });
      expect(result.success).toBe(true);
    });
  });

  describe("staffLoginSchema", () => {
    it("passes with username + password", () => {
      const result = staffLoginSchema.safeParse({
        username: "john_doe",
        password: "password123"
      });
      expect(result.success).toBe(true);
    });

    it("fails when username is empty", () => {
      const result = staffLoginSchema.safeParse({
        username: "",
        password: "password123"
      });
      expect(result.success).toBe(false);
    });
  });

  describe("forgotPasswordSchema", () => {
    it("passes with valid email", () => {
      const result = forgotPasswordSchema.safeParse({
        email: "test@example.com"
      });
      expect(result.success).toBe(true);
    });

    it("fails with invalid email", () => {
      const result = forgotPasswordSchema.safeParse({
        email: "invalid-email"
      });
      expect(result.success).toBe(false);
    });
  });

  describe("resetPasswordSchema", () => {
    it("passes when newPassword === confirmPassword", () => {
      const result = resetPasswordSchema.safeParse({
        userId: "user-123",
        newPassword: "password123",
        confirmPassword: "password123"
      });
      expect(result.success).toBe(true);
    });

    it("fails when passwords do not match", () => {
      const result = resetPasswordSchema.safeParse({
        userId: "user-123",
        newPassword: "password123",
        confirmPassword: "different123"
      });
      expect(result.success).toBe(false);
    });

    it("fails when newPassword is shorter than 8 chars", () => {
      const result = resetPasswordSchema.safeParse({
        userId: "user-123",
        newPassword: "pass",
        confirmPassword: "pass"
      });
      expect(result.success).toBe(false);
    });
  });
});