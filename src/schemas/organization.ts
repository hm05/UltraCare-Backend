import { z } from "zod";

export const organizationPricingSchema = z.object({
  xrayPrice: z
    .coerce
    .number()
    .nonnegative("x-ray price must be zero or positive"),
  ctPrice: z
    .coerce
    .number()
    .nonnegative("CT price must be zero or positive"),
  mriPrice: z
    .coerce
    .number()
    .nonnegative("MRI price must be zero or positive"),
  ultrasoundPrice: z
    .coerce
    .number()
    .nonnegative("Ultrasound price must be zero or positive"),
});

export type OrganizationPricingInput = z.infer<typeof organizationPricingSchema>;

