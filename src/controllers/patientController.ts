import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { patientSearchQuerySchema } from "../schemas/case";
import { patientSearchService, patientChronologyService } from "../services/patientService";

type AppContext = Context<AppBindings>;

export const patientSearchHandler = async (c: AppContext) => {
  try {
    const raw = c.req.query();
    const parsed = patientSearchQuerySchema.safeParse({
      q:          raw.q          || undefined,
      phone:      raw.phone      || undefined,
      caseNumber: raw.caseNumber || undefined,
    });

    if (!parsed.success) {
      return c.json({ error: "Validation failed", details: parsed.error.flatten().fieldErrors }, 400);
    }

    const user = c.get("user");

    const result = await patientSearchService(getSupabaseAdmin(c.env), user.id, parsed.data);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("patientSearch handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};

export const patientChronologyHandler = async (c: AppContext) => {
  try {
    const patientId = c.req.param("patientId");
    if (!patientId) return c.json({ error: "patientId is required" }, 400);

    const user = c.get("user");

    const result = await patientChronologyService(getSupabaseAdmin(c.env), user.id, patientId);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("patientChronology handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};