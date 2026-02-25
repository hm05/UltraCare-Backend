import type { Context } from "hono";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { contactRequestSchema } from "../schemas/contact";

type AppContext = Context<AppBindings>;

/**
 * Handle contact form submission.
 * Stores the request in the database.
 * In production, also sends an email notification to ultracare@nexeo-security.tech
 */
export const submitContactHandler = async (c: AppContext) => {
    try {
        const json = await c.req.json().catch(() => ({}));
        const parseResult = contactRequestSchema.safeParse(json);

        if (!parseResult.success) {
            const errors = parseResult.error.flatten().fieldErrors;
            return c.json({ error: "Validation failed", details: errors }, 400);
        }

        const { name, email, subject, message } = parseResult.data;
        const adminSupabase = getSupabaseAdmin(c.env);

        // Store in database
        const { data, error } = await adminSupabase
            .from("contact_requests")
            .insert({
                name,
                email,
                subject: subject ?? null,
                message,
            })
            .select("id, name, email, subject, created_at")
            .single();

        if (error || !data) {
            console.error("Contact request insert error:", error);
            return c.json(
                { error: error?.message ?? "Unable to submit contact request" },
                500,
            );
        }

        // TODO: In production, send email notification to ultracare@nexeo-security.tech
        // using a service like Resend, SendGrid, or Supabase Edge Functions.
        // For now, we log the request.
        console.log(`Contact request received from ${name} (${email}): ${subject ?? "No subject"}`);

        return c.json(
            {
                message: "Thank you for contacting us! We'll get back to you soon.",
                requestId: data.id,
            },
            201,
        );
    } catch (err) {
        console.error("submitContact handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};
