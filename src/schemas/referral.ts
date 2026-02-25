import { z } from "zod";

export const createReferralDoctorSchema = z.object({
  doctorName: z.string().min(1, "Doctor name is required"),
  hospitalName: z.string().min(1, "Hospital name is required"),
  designation: z.string().optional(),
  phone: z.string().optional(),
  referralPercentage: z
    .coerce
    .number()
    .min(0, "Referral percentage cannot be negative")
    .max(100, "Referral percentage cannot exceed 100"),
});

export type CreateReferralDoctorInput = z.infer<typeof createReferralDoctorSchema>;

export const updateReferralDoctorSchema = z.object({
  doctorName: z.string().min(1).optional(),
  hospitalName: z.string().min(1).optional(),
  designation: z.string().optional(),
  phone: z.string().optional(),
  referralPercentage: z
    .coerce
    .number()
    .min(0)
    .max(100)
    .optional(),
});

export type UpdateReferralDoctorInput = z.infer<typeof updateReferralDoctorSchema>;

export const dateRangeQuerySchema = z.object({
  startDate: z
    .string()
    .regex(
      /^\d{4}-\d{2}-\d{2}$/,
      "Start date must be in YYYY-MM-DD format",
    )
    .optional(),
  endDate: z
    .string()
    .regex(
      /^\d{4}-\d{2}-\d{2}$/,
      "End date must be in YYYY-MM-DD format",
    )
    .optional(),
});

export type DateRangeQuery = z.infer<typeof dateRangeQuerySchema>;

export const modifiedCollectionExportSchema = z.object({
  percentage: z
    .coerce
    .number()
    .min(0, "Percentage cannot be negative")
    .max(100, "Percentage cannot exceed 100"),
  format: z.enum(["pdf", "xlsx", "md"]),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export type ModifiedCollectionExportInput = z.infer<typeof modifiedCollectionExportSchema>;
