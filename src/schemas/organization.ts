import { z } from "zod";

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

export const organizationPricingSchema = z.object({
  xrayPrice: z
    .coerce
    .number()
    .nonnegative("X-Ray price must be zero or positive"),
  ctPrice: z
    .coerce
    .number()
    .nonnegative("C.T. price must be zero or positive"),
  mriPrice: z
    .coerce
    .number()
    .nonnegative("M.R.I. price must be zero or positive"),
  sonographyPrice: z
    .coerce
    .number()
    .nonnegative("Sonography price must be zero or positive"),
  obsSonographyPrice: z
    .coerce
    .number()
    .nonnegative("Obs. Sonography price must be zero or positive"),
  defaultPrice: z
    .coerce
    .number()
    .nonnegative("Default price must be zero or positive")
    .optional(),
});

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

export type OrganizationPricingInput = z.infer<typeof organizationPricingSchema>;
