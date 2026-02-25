import { z } from "zod";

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

export type OrganizationPricingInput = z.infer<typeof organizationPricingSchema>;
