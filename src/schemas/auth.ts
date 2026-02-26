import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters"),
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  phone: z.string().optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const organizationSetupSchema = z.object({
  organizationName: z.string().min(1, "Organization name is required"),
  organizationAddress: z.string().optional(),
  organizationPhone: z.string().optional(),
  organizationEmail: z.string().email("Invalid organization email").optional(),
  registrationNumber: z.string().optional(),
  website: z.string().optional(),
  logoUrl: z.string().optional(),
  pricing: z
    .object({
      xrayPrice: z.coerce.number().nonnegative().optional(),
      ctPrice: z.coerce.number().nonnegative().optional(),
      mriPrice: z.coerce.number().nonnegative().optional(),
      sonographyPrice: z.coerce.number().nonnegative().optional(),
      obsSonographyPrice: z.coerce.number().nonnegative().optional(),
      defaultPrice: z.coerce.number().nonnegative().optional(),
    })
    .optional(),
});

export type OrganizationSetupInput = z.infer<typeof organizationSetupSchema>;

export const createStaffSchema = z.object({
  username: z
    .string()
    .min(3, "Username must be at least 3 characters")
    .max(30, "Username must be at most 30 characters")
    .regex(
      /^[a-zA-Z0-9_]+$/,
      "Username can only contain letters, numbers, and underscores",
    ),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters"),
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  phone: z.string().optional(),
  salary: z.coerce.number().nonnegative("Salary cannot be negative").optional(),
  changePasswordOnLogin: z.boolean().optional().default(false),
});

export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const staffLoginSchema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

export type StaffLoginInput = z.infer<typeof staffLoginSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().email("Invalid email address"),
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    userId: z.string().min(1, "User id is required"),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters"),
    confirmPassword: z
      .string()
      .min(8, "Password confirmation must be at least 8 characters"),
  })
  .refine(
    (data) => data.newPassword === data.confirmPassword,
    {
      path: ["confirmPassword"],
      message: "Passwords do not match",
    },
  );

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
