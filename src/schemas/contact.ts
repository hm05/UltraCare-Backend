import { z } from "zod";

export const contactRequestSchema = z.object({
    name: z.string().min(1, "Name is required"),
    email: z.string().email("Invalid email address"),
    subject: z.string().optional(),
    message: z.string().min(1, "Message is required").max(5000, "Message too long"),
});

export type ContactRequestInput = z.infer<typeof contactRequestSchema>;
