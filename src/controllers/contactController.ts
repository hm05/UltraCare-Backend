import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { contactRequestSchema } from "../schemas/contact";
import { submitContactService } from "../services/contactService";

type AppContext = Context<AppBindings>;

export const submitContactHandler = async (c: AppContext) => {
  try {
    const json = await c.req.json().catch(() => ({}));
    const parsed = contactRequestSchema.safeParse(json);

    if (!parsed.success) {
      return c.json({ error: "Validation failed", details: parsed.error.flatten().fieldErrors }, 400);
    }

    const result = await submitContactService(getSupabaseAdmin(c.env), c.env.RESEND_API_KEY, c.env.EMAIL_FROM, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(
      {
        message: "Thank you for contacting us! We'll get back to you soon.",
        requestId: result.data!.id,
      },
      201,
    );
  } catch (err) {
    console.error("submitContact handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};