import { createMiddleware } from "hono/factory";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import { captureServiceError } from "../utils/sentry";

// Assumes a `role` column exists on the `profiles` table and that:
// - staff have role = 'staff'
// - doctors/admins have role = 'doctor' or 'admin'.

async function getUserRole(c: Parameters<ReturnType<typeof createMiddleware<AppBindings>>>[0]) {
  const user = c.get("user");

  if (!user?.id) {
    return { role: null as string | null, errorResponse: c.json({ error: "Unauthorized" }, 401) };
  }

  const supabase = getSupabaseAdmin(c.env);

  const { data, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (error) {
    captureServiceError(error, "getUserRole");
    return {
      role: null as string | null,
      errorResponse: c.json({ error: "Unable to verify permissions" }, 500),
    };
  }

  if (!data?.role) {
    return {
      role: null as string | null,
      errorResponse: c.json({ error: "Forbidden" }, 403),
    };
  }

  return { role: data.role as string, errorResponse: null };
}

export const doctorOnly = createMiddleware<AppBindings>(async (c, next) => {
  const { role, errorResponse } = await getUserRole(c);

  if (errorResponse) {
    return errorResponse;
  }

  if (role !== "doctor" && role !== "admin") {
    return c.json({ error: "Forbidden" }, 403);
  }

  await next();
});

export const staffOnly = createMiddleware<AppBindings>(async (c, next) => {
  const { role, errorResponse } = await getUserRole(c);

  if (errorResponse) {
    return errorResponse;
  }

  if (role !== "staff") {
    return c.json({ error: "Forbidden" }, 403);
  }

  await next();
});


