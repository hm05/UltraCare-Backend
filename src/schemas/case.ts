import { z } from "zod";

export const serviceTypeEnum = z.enum([
  "Sonography",
  "Obs. Sonography",
  "C.T.",
  "M.R.I.",
  "X-Ray",
  "N.A.",
]);

export const paymentModeEnum = z.enum([
  "cash",
  "card",
  "upi",
  "other",
]);

export const patientBaseSchema = z.object({
  name: z.string().min(1, "Patient name is required"),
  sex: z.enum(["Male", "Female", "Other"]),
  dateOfBirth: z.string().optional(), // ISO date string
  ageYears: z.coerce.number().int().min(0).max(150).optional(),
  ageMonths: z.coerce.number().int().min(0).max(11).optional(),
  address: z.string().min(1, "Address is required"),
  pincode: z.string().optional(),
  guardianName: z.string().min(1, "Spouse / Father name is required"),
  phone: z.string().min(5, "Phone number seems too short"),
  // Female-specific fields (sonography)
  numberOfBoys: z.coerce.number().int().min(0).optional(),
  numberOfGirls: z.coerce.number().int().min(0).optional(),
  lmp: z.string().optional(), // Last Menstrual Period — ISO date
  lastIntercourseDate: z.string().optional(), // ISO date
});

export type PatientBaseInput = z.infer<typeof patientBaseSchema>;

export const createCaseSchema = z
  .object({
    // If provided, we will link to an existing patient.
    patientId: z.string().uuid().optional(),
    // Otherwise, we will create a new patient with this data.
    patient: patientBaseSchema.optional(),
    serviceType: serviceTypeEnum,
    referredBy: z.string().min(1, "Referred by is required"),
    attendingStaff: z.string().optional(), // Selected from dropdown, free text
    // If omitted, backend will fall back to organization defaults.
    amount: z
      .coerce
      .number()
      .nonnegative("Amount must be zero or positive")
      .optional(),
    paymentMode: paymentModeEnum,
  })
  .refine(
    (data) => !!data.patientId || !!data.patient,
    {
      path: ["patient"],
      message: "Either patientId or patient details must be provided",
    },
  );

export type CreateCaseInput = z.infer<typeof createCaseSchema>;

export const logVisitSchema = z.object({
  // Optional explicit visit date; if omitted we use "now"
  visitDate: z.string().datetime().optional(),
  notes: z.string().max(2000).optional(),
});

export type LogVisitInput = z.infer<typeof logVisitSchema>;

export const createReportSchema = z.object({
  type: serviceTypeEnum, // Sonography / C.T. / M.R.I. / X-Ray / etc.
  content: z.string().min(1, "Report content is required"),
});

export type CreateReportInput = z.infer<typeof createReportSchema>;

export const patientSearchQuerySchema = z
  .object({
    q: z.string().min(1).optional(),
    phone: z.string().min(3).optional(),
  })
  .refine(
    (data) => !!data.q || !!data.phone,
    {
      path: ["q"],
      message: "Provide at least a name fragment or phone number",
    },
  );

export type PatientSearchQuery = z.infer<typeof patientSearchQuerySchema>;

export const dailyCasesQuerySchema = z.object({
  date: z
    .string()
    .regex(
      /^\d{4}-\d{2}-\d{2}$/,
      "Date must be in YYYY-MM-DD format",
    )
    .optional(),
});

export type DailyCasesQuery = z.infer<typeof dailyCasesQuerySchema>;
