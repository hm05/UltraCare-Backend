import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { getOrganizationLogsService } from "../services/logService";

type AppContext = Context<AppBindings>;

export const getOrganizationLogsHandler = async (c: AppContext) => {
  try {
    const user = c.get("user");

    const result = await getOrganizationLogsService(getSupabaseAdmin(c.env), user.id);
    if (result.error) return c.json({ error: result.error }, (result.status ?? 500) as ContentfulStatusCode);

    return c.json(result.data);
  } catch (err) {
    console.error("Activity logs handler error:", err);
    return c.json({ error: "Internal Server Error" }, 500);
  }
};