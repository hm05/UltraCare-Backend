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
  "Cash",
  "UPI",
  "Card",
  "Cheque",
  "NEFT",
  "Other",
]);

export const patientBaseSchema = z.object({
  name: z.string().min(1, "Patient name is required"),
  sex: z.enum(["Male", "Female", "Other"]),
  dateOfBirth: z.string().optional(),
  ageYears: z.coerce.number().int().min(0).max(150).optional(),
  ageMonths: z.coerce.number().int().min(0).max(11).optional(),
  addressLine1: z.string().min(1, "Address line 1 is required"),
  addressLine2: z.string().optional(),
  addressLine3: z.string().optional(),
  area: z.string().optional(),
  city: z.string().optional(),
  pincode: z.string().optional(),
  guardianName: z.string().min(1, "Husband / Guardian name is required"),
  phone: z.string().min(5, "Phone number seems too short"),
  alternatePhone: z.string().optional(),
  // Female-specific fields
  numberOfBoys: z.coerce.number().int().min(0).optional(),
  numberOfGirls: z.coerce.number().int().min(0).optional(),
  lmp: z.string().optional(),
  pregnancyWeeks: z.coerce.number().int().min(0).optional(),
  pregnancyDays: z.coerce.number().int().min(0).max(6).optional(),
});

export type PatientBaseInput = z.infer<typeof patientBaseSchema>;

export const createCaseSchema = z
  .object({
    patientId: z.string().uuid().optional(),
    patient: patientBaseSchema.optional(),
    serviceType: serviceTypeEnum,
    referredBy: z.string().optional(),
    attendingStaff: z.string().optional(),
    amount: z
      .coerce
      .number()
      .nonnegative("Amount must be zero or positive")
      .optional(),
    paymentMode: paymentModeEnum,
    caseDate: z.string().optional(), // ISO date, defaults to now
  })
  .refine(
    (data) => !!data.patientId || !!data.patient,
    {
      path: ["patient"],
      message: "Either patientId or patient details must be provided",
    },
  );

export type CreateCaseInput = z.infer<typeof createCaseSchema>;

export const editCaseSchema = z.object({
  serviceType: serviceTypeEnum.optional(),
  referredBy: z.string().min(1).optional(),
  attendingStaff: z.string().optional(),
  amount: z.coerce.number().nonnegative().optional(),
  paymentMode: paymentModeEnum.optional(),
});

export type EditCaseInput = z.infer<typeof editCaseSchema>;

export const logVisitSchema = z.object({
  visitDate: z.string().optional(),
  reason: z.string().optional(),
  attendingStaffId: z.string().uuid().optional(),
  clinicalNotes: z.string().max(5000).optional(),
  amount: z.coerce.number().nonnegative("Amount must be zero or positive").optional(),
  paymentMode: paymentModeEnum.optional(),
});

export type LogVisitInput = z.infer<typeof logVisitSchema>;

export const createReportSchema = z.object({
  type: serviceTypeEnum.optional(), // Make type optional, as uploaded files might not strictly have a serviceType mapping early on
  content: z.string().optional(),
  description: z.string().optional(),
  imageUrl: z.string().url().optional(),
  reportType: z.string().optional(), // File upload categories (Report, Scan, X-Ray, etc.)
}).refine(
  (data) => !!data.content || !!data.imageUrl,
  {
    path: ["content"],
    message: "Either text content or an uploaded image URL is required"
  }
);

export type CreateReportInput = z.infer<typeof createReportSchema>;

export const createDocumentSchema = z.object({
  fileUrl: z.string().url("Valid file URL is required"),
  fileName: z.string().min(1, "File name is required"),
  fileType: z.string().optional(),
  notes: z.string().optional()
});

export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;

export const patientSearchQuerySchema = z
  .object({
    q: z.string().min(1).optional(),
    phone: z.string().min(3).optional(),
    caseNumber: z.string().optional(),
  })
  .refine(
    (data) => !!data.q || !!data.phone || !!data.caseNumber,
    {
      path: ["q"],
      message: "Provide at least a name, phone number, or case number",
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
